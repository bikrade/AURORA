import logging
from collections.abc import Awaitable, Callable
from datetime import timedelta
from typing import Any
from uuid import UUID

import httpx
from azure.core.exceptions import AzureError
from fastapi import HTTPException
from openai import OpenAIError
from pydantic import ValidationError
from sqlalchemy import or_, select, update
from sqlalchemy.exc import IntegrityError

from aurora import models as m
from aurora.agents.contracts import HostedInvocation, HostedResult, RoleId
from aurora.agents.inference import ROLE_TIMEOUT_SECONDS, ModelCall, call_foundry, infer_role
from aurora.agents.tools import (
    ROLE_TOOLS,
    SessionProvider,
    evidence_snapshot,
    role_tools,
    tool_record,
)
from aurora.config import settings
from aurora.db import SessionFactory
from aurora.services import analysis, audit, get

logger = logging.getLogger("aurora.agents")
MAX_ROLE_ATTEMPTS = 2
type HostedCall = Callable[[HostedInvocation], Awaitable[HostedResult]]


async def run_role(
    incident_id: str,
    role: RoleId,
    *,
    sessions: SessionProvider = SessionFactory,
    model_call: ModelCall = call_foundry,
    hosted_call: HostedCall | None = None,
    role_release: tuple[str, str] | None = None,
) -> dict[str, Any]:
    config = settings()
    if not config.foundry_project_endpoint or not config.foundry_model:
        raise HTTPException(503, "Foundry endpoint and model deployment must be configured.")
    if config.environment == "azure" and (hosted_call is None or role_release is None):
        raise HTTPException(503, "Azure role execution requires its pinned hosted endpoint.")
    if (hosted_call is None) != (role_release is None):
        raise ValueError("A hosted role call must identify its immutable version and commit.")
    hosted_release = (
        {"version": role_release[0], "commit": role_release[1]} if role_release else None
    )
    token = m.new_id()
    with sessions() as db:
        workflow = db.scalar(select(m.Workflow).where(m.Workflow.incident_id == incident_id))
        if workflow is None or workflow.execution_mode != "connected":
            raise HTTPException(409, "Foundry roles require an explicit connected workflow.")
        autonomy_level = workflow.autonomy_level
        record = db.scalar(
            select(m.AgentExecution).where(
                m.AgentExecution.incident_id == incident_id, m.AgentExecution.agent_id == role
            )
        )
        if record is not None and record.status == "COMPLETED":
            if record.result.get("hosted_release") != hosted_release:
                raise HTTPException(409, "This incident belongs to a different role release.")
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
    try:
        hosted_tools: list[m.ToolExecution] = []
        if hosted_call is not None and role_release is not None:
            with sessions() as db:
                snapshots = [
                    evidence_snapshot(db, role, incident_id, name) for name in ROLE_TOOLS[role]
                ]
            request = HostedInvocation.model_validate(
                {
                    "incident_id": incident_id,
                    "expected_version": role_release[0],
                    "expected_commit": role_release[1],
                    "autonomy_level": autonomy_level,
                    "evidence": snapshots,
                }
            )
            response = await hosted_call(request)
            used = set(response.used_evidence)
            if (
                response.incident_id != UUID(incident_id)
                or response.role != role
                or (response.version, response.commit) != role_release
                or len(used) != len(response.used_evidence)
                or not used.issubset({snapshot.evidence_id for snapshot in snapshots})
            ):
                raise ValueError("The hosted result does not match the pinned role invocation.")
            hosted_tools = [
                tool_record(snapshot, role, incident_id)
                for snapshot in snapshots
                if snapshot.evidence_id in used
            ]
            inference = response.inference
        else:
            inference = await infer_role(
                incident_id,
                role,
                autonomy_level,
                role_tools(role, incident_id, sessions),
                endpoint=config.foundry_project_endpoint,
                model=config.foundry_model,
                azure=False,
                model_call=model_call,
            )
        report = inference.report
        if autonomy_level == 1 and (
            report.recommendations or report.next_actions or report.quote_id is not None
        ):
            raise ValueError("An L1 observation cannot contain advice or an action selection.")
        with sessions() as db:
            evidence = (
                {tool.id for tool in hosted_tools}
                if hosted_call is not None
                else set(
                    db.scalars(
                        select(m.ToolExecution.id).where(
                            m.ToolExecution.incident_id == incident_id,
                            m.ToolExecution.agent_id == role,
                        )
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
                    "response_id": inference.response_id,
                    "duration_ms": inference.duration_ms,
                    "usage": inference.usage,
                },
            }
            if hosted_release is not None:
                result["hosted_release"] = hosted_release
            saved = db.scalar(
                update(m.AgentExecution)
                .where(m.AgentExecution.id == task_id, m.AgentExecution.lease_token == token)
                .values(status="COMPLETED", result=result, lease_until=None, lease_token=None)
                .returning(m.AgentExecution.id)
            )
            if saved is None:
                raise HTTPException(409, "The role lease changed before its result was committed.")
            db.add_all(hosted_tools)
            audit(
                db, incident_id, role, "agent", "Foundry completed a bounded evidence-based report."
            )
            db.commit()
            return result
    except (
        TimeoutError,
        OpenAIError,
        AzureError,
        httpx.HTTPError,
        ValidationError,
        ValueError,
    ) as error:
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
