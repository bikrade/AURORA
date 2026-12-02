import asyncio
from collections.abc import Awaitable, Callable
from importlib.resources import files
from time import monotonic
from uuid import UUID

from agent_framework import Agent, AgentResponse, FunctionTool, create_harness_agent
from agent_framework_foundry import FoundryChatClient
from agent_framework_openai import OpenAIChatOptions
from azure.identity.aio import DefaultAzureCredential, ManagedIdentityCredential
from opentelemetry import trace

from aurora.agents.contracts import RoleId, RoleInference, RoleReport

ROLE_TIMEOUT_SECONDS = 60
MAX_OUTPUT_TOKENS = 1200
type RoleAgent = Agent[OpenAIChatOptions[RoleReport]]
type ModelCall = Callable[[RoleAgent, str], Awaitable[AgentResponse[RoleReport]]]
tracer = trace.get_tracer(__name__)


async def call_foundry(agent: RoleAgent, message: str) -> AgentResponse[RoleReport]:
    return await agent.run(message, session=agent.create_session())


async def infer_role(
    incident_id: str,
    role: RoleId,
    autonomy_level: int,
    tools: list[FunctionTool],
    *,
    endpoint: str,
    model: str,
    azure: bool,
    identity: UUID | None = None,
    model_call: ModelCall = call_foundry,
) -> RoleInference:
    if not endpoint or not model:
        raise ValueError("An explicit Foundry project endpoint and model are required.")
    started = monotonic()
    credential = (
        ManagedIdentityCredential(client_id=str(identity) if identity else None)
        if azure
        else DefaultAzureCredential(exclude_interactive_browser_credential=True)
    )
    with tracer.start_as_current_span(
        "aurora.role.inference",
        attributes={"aurora.role": role, "aurora.incident_id": incident_id, "aurora.model": model},
        record_exception=False,
        set_status_on_exception=False,
    ):
        async with (
            credential,
            FoundryChatClient[OpenAIChatOptions[RoleReport]](
                project_endpoint=endpoint,
                model=model,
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
            agent: RoleAgent = create_harness_agent(
                client=client,
                name=role,
                agent_instructions=files("aurora.agents")
                .joinpath(f"prompts/{role}.txt")
                .read_text(),
                tools=tools,
                disable_file_memory=True,
                disable_web_search=True,
                disable_tool_auto_approval=True,
                loop_max_iterations=1,
                max_context_window_tokens=4096,
                max_output_tokens=MAX_OUTPUT_TOKENS,
                skills_paths=str(files("aurora.agents").joinpath("skills")),
                default_options=options,
            )
            response = await asyncio.wait_for(
                model_call(
                    agent,
                    f"Assess assigned incident {incident_id}. Call your read tools and cite their "
                    f"evidence_id values. This run is L{autonomy_level}. "
                    "At L1 return observations only: recommendations and next_actions must be "
                    "empty and quote_id must be null. Return the structured report only.",
                ),
                timeout=ROLE_TIMEOUT_SECONDS,
            )
        return RoleInference.model_validate(
            {
                "report": response.value,
                "response_id": response.response_id,
                "duration_ms": round((monotonic() - started) * 1000),
                "usage": {
                    key: count
                    for key, count in (response.usage_details or {}).items()
                    if key in {"input_token_count", "output_token_count", "total_token_count"}
                    and type(count) is int
                    and count >= 0
                }
                or None,
            }
        )
