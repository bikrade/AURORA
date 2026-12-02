"""Publish four immutable versions in the approved child Foundry project."""

import json
import re
import time
from pathlib import Path
from uuid import UUID

from aurora.agents.contracts import ROLES
from aurora.connected.config import MODEL_DEPLOYMENT, PROJECT_ENDPOINT
from azure.ai.projects import AIProjectClient
from azure.ai.projects.models import (
    AgentEndpointProtocol,
    ContainerConfiguration,
    HostedAgentDefinition,
    ProtocolVersionRecord,
    SessionConfiguration,
)
from azure.core.exceptions import ResourceNotFoundError
from azure.identity import AzureCliCredential

from connected.bootstrap import SUBSCRIPTION, command

ACCOUNT = (
    f"/subscriptions/{SUBSCRIPTION}/resourceGroups/rg-aurora-dev"
    "/providers/Microsoft.CognitiveServices/accounts/bd-ai-foundry-resource"
)


def verify_adopted_project() -> None:
    project = command(
        "az",
        "resource",
        "show",
        "--ids",
        f"{ACCOUNT}/projects/aurora-connected",
        "--api-version",
        "2026-09-01",
        "--output",
        "json",
    )
    if (
        project["location"] != "swedencentral"
        or project["properties"]["provisioningState"] != "Succeeded"
        or project["properties"]["endpoints"]["AI Foundry API"].rstrip("/") != PROJECT_ENDPOINT
        or project["tags"].get("Mode") != "Connected"
    ):
        raise RuntimeError("The Foundry project does not match the reviewed isolated child.")
    model = command(
        "az",
        "resource",
        "show",
        "--ids",
        f"{ACCOUNT}/deployments/{MODEL_DEPLOYMENT}",
        "--api-version",
        "2025-06-01",
        "--output",
        "json",
    )
    if (
        model["properties"]["provisioningState"] != "Succeeded"
        or model["sku"]["name"] != "Standard"
        or model["properties"]["model"]["name"] != "gpt-4.1-mini"
        or model["properties"]["model"]["version"] != "2025-04-14"
    ):
        raise RuntimeError("The approved regional Foundry model is absent; no substitute allowed.")


def publish(image: str, build: dict, output: Path) -> dict:
    from connected.azure import require_workflow

    if require_workflow() != build["commit"] or not re.fullmatch(
        r"acrauroraconnected[a-z0-9]+\.azurecr\.io/aurora-connected-role@sha256:[a-f0-9]{64}",
        image,
    ):
        raise RuntimeError("Role publication requires the exact reviewed Connected image digest.")
    verify_adopted_project()
    versions = {}
    principals: set[str] = set()
    with (
        AzureCliCredential() as credential,
        AIProjectClient(endpoint=PROJECT_ENDPOINT, credential=credential) as project,
    ):
        for role in ROLES:
            name, label = f"aurora-{role}", f"{build['version']}-{build['build_id']}"
            definition = HostedAgentDefinition(
                cpu="1",
                memory="2Gi",
                container_configuration=ContainerConfiguration(image=image),
                protocol_versions=[
                    ProtocolVersionRecord(
                        protocol=AgentEndpointProtocol.INVOCATIONS, version="2.0.0"
                    )
                ],
                session_configuration=SessionConfiguration(idle_timeout_seconds=120),
                environment_variables={
                    "AURORA_CONNECTED_ROLE_ID": role,
                    "AURORA_CONNECTED_ROLE_VERSION": label,
                    "AURORA_CONNECTED_RELEASE_COMMIT": build["commit"],
                    "PYTHONNOUSERSITE": "1",
                    "OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT": "false",
                },
            )
            try:
                previous = list(project.agents.list_versions(agent_name=name))
            except ResourceNotFoundError:
                previous = []
            if any(
                (item.metadata or {}).get("aurora_build_id") != build["build_id"]
                for item in previous
            ):
                raise RuntimeError(
                    f"{name} already has a different release; first activation cannot replace it."
                )
            if len(previous) > 1:
                raise RuntimeError(f"{name} has ambiguous versions; do not create another.")
            version = (
                previous[0]
                if previous
                else project.agents.create_version(
                    agent_name=name,
                    definition=definition,
                    metadata={
                        "aurora_build_id": build["build_id"],
                        "aurora_commit": build["commit"],
                    },
                )
            )
            deadline = time.monotonic() + 600
            while time.monotonic() < deadline:
                current = project.agents.get_version(agent_name=name, agent_version=version.version)
                status = current.get("status")
                if status == "active":
                    break
                if status in {"failed", "deleting", "deleted"}:
                    raise RuntimeError(f"Hosted role {name} version {version.version}: {status}.")
                time.sleep(10)
            else:
                raise TimeoutError(f"{name} is still provisioning; inspect the same version.")
            observed = current.definition.as_dict()
            expected = definition.as_dict()
            if any(observed.get(key) != value for key, value in expected.items()):
                raise RuntimeError(
                    f"The active {name} version does not match the expected definition."
                )
            agent = project.agents.get(agent_name=name)
            identity = agent.instance_identity
            if identity is None:
                raise RuntimeError(f"Foundry did not return a scoped identity for {name}.")
            principal = str(UUID(identity["principal_id"]))
            if not UUID(principal).int or principal in principals:
                raise RuntimeError("The four hosted roles must have distinct Entra identities.")
            principals.add(principal)
            versions[role] = {
                "version": label,
                "platform_version": version.version,
                "commit": build["commit"],
                "endpoint": f"{PROJECT_ENDPOINT}/agents/{name}/endpoint/protocols/invocations",
                "image": image,
                "status": "active",
                "agent_identity": principal,
            }
    (output / "foundry-candidate-versions.json").write_text(json.dumps(versions, indent=2))
    return versions
