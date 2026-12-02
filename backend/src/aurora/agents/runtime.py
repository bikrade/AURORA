import asyncio
import logging
from collections.abc import Awaitable, Callable
from datetime import timedelta
from importlib.resources import files
from time import monotonic
from typing import Any

from agent_framework import Agent, AgentResponse
from agent_framework_foundry import FoundryChatClient
from agent_framework_openai import OpenAIChatOptions
from azure.core.exceptions import AzureError
from azure.identity.aio import DefaultAzureCredential
from fastapi import HTTPException
from openai import OpenAIError
from pydantic import ValidationError
from sqlalchemy import or_, select, update
from sqlalchemy.exc import IntegrityError

from aurora import models as m
from aurora.agents.contracts import RoleId, RoleReport
from aurora.agents.tools import SessionProvider, role_tools
from aurora.config import settings
from aurora.db import SessionFactory
from aurora.services import analysis, audit, get

logger = logging.getLogger("aurora.agents")
ROLE_TIMEOUT_SECONDS = 60
MAX_ROLE_ATTEMPTS = 2
MAX_OUTPUT_TOKENS = 1200
type RoleAgent = Agent[OpenAIChatOptions[RoleReport]]
ModelCall = Callable[[RoleAgent, str], Awaitable[AgentResponse[RoleReport]]]


async def call_foundry(agent: RoleAgent, message: str) -> AgentResponse[RoleReport]:
    return await agent.run(message)


async def run_role(
    incident_id: str,
    role: RoleId,
    *,
    sessions: SessionProvider = SessionFactory,
    model_call: ModelCall = call_foundry,
) -> dict[str, Any]:
    config = settings()
    if not config.foundry_project_endpoint or not config.foundry_model:
        raise HTTPException(503, "Foundry endpoint and model deployment must be configured.")
    token = m.new_id()
    with sessions() as db:
        workflow = db.scalar(select(m.Workflow).where(m.Workflow.incident_id == incident_id))
        if workflow is None or workflow.execution_mode != "connected":
            raise HTTPException(409, "Foundry roles require an explicit connected workflow.")
        record = db.scalar(
            select(m.AgentExecution).where(
                m.AgentExecution.incident_id == incident_id, m.AgentExecution.agent_id == role
            )
        )
        if record is not None and record.status == "COMPLETED":
            return record.result
        if record is None:
            record = m.AgentExecution(
                incident_id=incident_id,
                agent_id=role,
                status="PENDING",
                model=config.foundry_model,
                result={},
            )
            db.add(record)
            try:
                db.flush()
            except IntegrityError as error:
                db.rollback()
                logger.info("A concurrent worker already claimed role %s for %s", role, incident_id)
                raise HTTPException(409, "Role execution was claimed by another worker.") from error
        claimed = db.scalar(
            update(m.AgentExecution)
            .where(
                m.AgentExecution.id == record.id,
                m.AgentExecution.status != "COMPLETED",
                m.AgentExecution.attempts < MAX_ROLE_ATTEMPTS,
                or_(
                    m.AgentExecution.lease_until.is_(None),
                    m.AgentExecution.lease_until <= m.utcnow(),
                ),
            )
            .values(
                status="RUNNING",
                lease_token=token,
                lease_until=m.utcnow() + timedelta(seconds=ROLE_TIMEOUT_SECONDS + 30),
                attempts=m.AgentExecution.attempts + 1,
            )
            .returning(m.AgentExecution.id)
        )
        if claimed is None:
            raise HTTPException(409, "Role is running or its bounded attempt limit was reached.")
        task_id = record.id
        db.commit()
    started = monotonic()
    try:
        instructions = files("aurora.agents").joinpath(f"prompts/{role}.txt").read_text()
        async with (
            DefaultAzureCredential(exclude_interactive_browser_credential=True) as credential,
            FoundryChatClient[OpenAIChatOptions[RoleReport]](
                project_endpoint=config.foundry_project_endpoint,
                model=config.foundry_model,
                credential=credential,
                timeout=ROLE_TIMEOUT_SECONDS,
                function_invocation_configuration={
                    "max_iterations": 4,
                    "max_function_calls": 4,
                    "max_duration_seconds": ROLE_TIMEOUT_SECONDS,
                    "include_detailed_errors": False,
                    "allow_concurrent_invocation": False,
                    "terminate_on_unknown_calls": True,
                },
            ) as client,
        ):
            options: OpenAIChatOptions[RoleReport] = {
                "max_tokens": MAX_OUTPUT_TOKENS,
                "response_format": RoleReport,
                "store": False,
            }
            agent = Agent[OpenAIChatOptions[RoleReport]](
                client=client,
                name=role,
                instructions=instructions,
                tools=role_tools(role, incident_id, sessions),
                default_options=options,
            )
            response = await asyncio.wait_for(
                model_call(
                    agent,
                    f"Assess assigned incident {incident_id}. Call your read tools and cite their "
                    "evidence_id values. Return the required structured report only.",
                ),
                timeout=ROLE_TIMEOUT_SECONDS,
            )
        report = RoleReport.model_validate(response.value)
        with sessions() as db:
            evidence = set(
                db.scalars(
                    select(m.ToolExecution.id).where(
                        m.ToolExecution.incident_id == incident_id,
                        m.ToolExecution.agent_id == role,
                    )
                )
            )
            if not {str(value) for value in report.evidence}.issubset(evidence):
                raise ValueError("The model cited evidence that the assigned role did not read.")
            incident = get(db, m.Incident, incident_id)
            if report.quote_id is not None and not any(
                option["quote_id"] == report.quote_id and option["eligible"]
                for option in analysis(db, incident)["options"]
            ):
                raise ValueError("The model referenced an unavailable or ineligible quotation.")
            result = {
                **report.model_dump(mode="json"),
                "agent_id": role,
                "incident_id": incident_id,
                "task_id": task_id,
                "status": "COMPLETED",
                "timestamp": m.utcnow().isoformat(),
                "telemetry": {
                    "model": config.foundry_model,
                    "response_id": response.response_id,
                    "duration_ms": round((monotonic() - started) * 1000),
                    "usage": response.usage_details,
                },
            }
            saved = db.scalar(
                update(m.AgentExecution)
                .where(m.AgentExecution.id == task_id, m.AgentExecution.lease_token == token)
                .values(status="COMPLETED", result=result, lease_until=None, lease_token=None)
                .returning(m.AgentExecution.id)
            )
            if saved is None:
                raise HTTPException(409, "The role lease changed before its result was committed.")
            audit(
                db, incident_id, role, "agent", "Foundry completed a bounded evidence-based report."
            )
            db.commit()
            return result
    except (TimeoutError, OpenAIError, AzureError, ValidationError, ValueError) as error:
        logger.warning("Foundry role %s failed for %s: %s", role, incident_id, type(error).__name__)
        with sessions() as db:
            db.execute(
                update(m.AgentExecution)
                .where(m.AgentExecution.id == task_id, m.AgentExecution.lease_token == token)
                .values(
                    status="FAILED",
                    result={"error": type(error).__name__, "inference_verified": False},
                    lease_until=None,
                    lease_token=None,
                )
            )
            audit(db, incident_id, role, "error", f"Foundry role failed: {type(error).__name__}.")
            db.commit()
        raise HTTPException(
            503, "Foundry role failed; no substitute response was generated."
        ) from error
