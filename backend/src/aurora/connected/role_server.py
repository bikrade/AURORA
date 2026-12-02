import json
import logging
from uuid import UUID

from azure.ai.agentserver.invocations import InvocationAgentServerHost
from azure.core.exceptions import AzureError
from fastapi import HTTPException
from openai import OpenAIError
from pydantic import ValidationError
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from aurora.agents.contracts import HostedInvocation, HostedResult
from aurora.agents.inference import infer_role
from aurora.agents.tools import snapshot_tools
from aurora.connected.config import MODEL_DEPLOYMENT, PROJECT_ENDPOINT, hosted_settings

app = InvocationAgentServerHost(configure_observability=None, access_log=None)
logger = logging.getLogger("aurora.connected.role")


@app.readiness_handler
async def readiness(_: Request) -> Response:
    return JSONResponse({"status": "ok", "role": hosted_settings().role_id})


async def assess(body: HostedInvocation) -> HostedResult:
    config = hosted_settings()
    role = config.role_id
    if (
        body.expected_version != config.role_version
        or body.expected_commit != config.release_commit
    ):
        raise HTTPException(409, "The serving hosted role does not match the pinned release.")
    used: set[UUID] = set()
    try:
        tools = snapshot_tools(role, body.evidence, used)
    except ValueError as error:
        raise HTTPException(422, str(error)) from None
    try:
        inference = await infer_role(
            str(body.incident_id),
            role,
            body.autonomy_level,
            tools,
            endpoint=PROJECT_ENDPOINT,
            model=MODEL_DEPLOYMENT,
            azure=True,
        )
        if not set(inference.report.evidence).issubset(used):
            raise ValueError("The report cited an uninvoked tool.")
        return HostedResult(
            incident_id=body.incident_id,
            role=role,
            version=config.role_version,
            commit=config.release_commit,
            inference=inference,
            used_evidence=sorted(used),
        )
    except (TimeoutError, OpenAIError, AzureError, ValidationError, ValueError) as error:
        logger.warning("Hosted role %s failed: %s", role, type(error).__name__)
        raise HTTPException(503, "Foundry inference failed; no substitute was generated.") from None


@app.invoke_handler
async def invoke(request: Request) -> Response:
    raw = bytearray()
    async for chunk in request.stream():
        if len(raw) + len(chunk) > 18_000:
            return JSONResponse({"detail": "The bounded evidence snapshot is too large."}, 413)
        raw.extend(chunk)
    try:
        body = HostedInvocation.model_validate_json(raw)
    except ValidationError:
        logger.info("Hosted role refused an invalid invocation schema.")
        return JSONResponse({"detail": "Invalid Connected role invocation."}, 422)
    try:
        result = await assess(body)
    except HTTPException as error:
        return JSONResponse({"detail": error.detail}, error.status_code)
    return JSONResponse(json.loads(result.model_dump_json()))
