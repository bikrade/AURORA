import json
from pathlib import Path
from uuid import uuid4

import pytest
from azure.ai.projects.models import AgentVersionDetails

from connected import candidate, publish_roles
from connected.bootstrap import LOCATION, SCOPE, TAGS
from connected.demo_access import check_test_pair, redirect_uri
from connected.foundry_children import checked_preview
from connected.grants import ACR_PULL, BUS_RECEIVE, PROJECT, plan

SUFFIX = "rifj6xd53bvtc"
PROVIDERS = f"{SCOPE}/providers"
OUTPUTS = {
    "registryId": f"{PROVIDERS}/Microsoft.ContainerRegistry/registries/acrauroraconnected{SUFFIX}",
    "serviceBusId": f"{PROVIDERS}/Microsoft.ServiceBus/namespaces/sb-aurora-connected-{SUFFIX}",
    "taskhubId": (
        f"{PROVIDERS}/Microsoft.DurableTask/schedulers/dts-aurora-connected-{SUFFIX}"
        "/taskHubs/aurora-connected"
    ),
    "applicationInsightsId": f"{PROVIDERS}/Microsoft.Insights/components/appi-aurora-connected",
}


def test_workload_grants_use_only_owned_resources_and_exact_broker_subscriptions() -> None:
    principals = {key: str(uuid4()) for key in ("github", "pull", "api", "worker")}
    project = str(uuid4())
    grant_plan = plan(OUTPUTS, principals, project)
    pull_scopes = {grant.scope for grant in grant_plan if grant.role == ACR_PULL}
    assert pull_scopes == {OUTPUTS["registryId"]}
    receives = {grant.scope for grant in grant_plan if grant.role == BUS_RECEIVE}
    assert len(receives) == 3
    assert all(scope.endswith("/subscriptions/aurora-connected-worker") for scope in receives)
    assert all(
        grant.scope.startswith(SCOPE + "/") or "/accounts/bd-ai-foundry-resource/" in grant.scope
        for grant in grant_plan
    )
    with pytest.raises(RuntimeError, match="escapes the owned"):
        plan(
            {
                **OUTPUTS,
                "registryId": OUTPUTS["registryId"].replace("rg-aurora-connected", "rg-aurora-dev"),
            },
            principals,
            project,
        )
    with pytest.raises(RuntimeError, match="escapes the owned"):
        plan({**OUTPUTS, "taskhubId": OUTPUTS["taskhubId"].rsplit("/", 2)[0]}, principals, project)


def test_child_preview_refuses_existing_changes_and_unrelated_creates() -> None:
    checked_preview(
        [
            {"resourceId": PROJECT, "changeType": "Create"},
            {
                "resourceId": PROJECT.replace("/projects/aurora-connected", ""),
                "changeType": "Ignore",
            },
        ]
    )
    with pytest.raises(RuntimeError, match="existing or unrelated"):
        checked_preview([{"resourceId": PROJECT, "changeType": "Modify"}])
    with pytest.raises(RuntimeError, match="existing or unrelated"):
        checked_preview(
            [{"resourceId": PROJECT.replace("aurora-connected", "other"), "changeType": "Create"}]
        )


def test_recovery_keeps_only_the_confirmed_previous_build_and_accepts_one_new_version() -> None:
    retained = (("gha-123-1", "a" * 40), ("gha-125-1", "c" * 40))
    repaired = ("gha-124-1", "b" * 40)

    def version(number: str, build: tuple[str, str]) -> AgentVersionDetails:
        return AgentVersionDetails(
            {
                "version": number,
                "status": "active",
                "metadata": {"aurora_build_id": build[0], "aurora_commit": build[1]},
            }
        )

    old = [version(str(index), binding) for index, binding in enumerate(retained, 1)]
    new = version("3", repaired)
    assert publish_roles.candidate_version("aurora-finance", old, repaired, retained) is None
    assert publish_roles.candidate_version("aurora-finance", [*old, new], repaired, retained) is new
    with pytest.raises(RuntimeError, match="version to retain"):
        publish_roles.candidate_version("aurora-finance", old[:1], repaired, retained)
    with pytest.raises(RuntimeError, match="unexpected"):
        publish_roles.candidate_version("aurora-finance", old, repaired, ())
    with pytest.raises(RuntimeError, match="ambiguous"):
        publish_roles.candidate_version("aurora-finance", [*old, new, new], repaired, retained)


@pytest.mark.parametrize(
    "preserved,provider_code",
    [(True, "InvalidTemplate"), (False, ""), (True, "AuthorizationFailed")],
)
def test_recovery_requires_preservation_and_the_known_pre_seed_failure(
    monkeypatch: pytest.MonkeyPatch, preserved: bool, provider_code: str
) -> None:
    sha = "a" * 40

    def gh(path: str) -> object:
        if path.endswith("/runs/123"):
            return {
                "workflow_id": 45,
                "head_branch": "main",
                "event": "workflow_dispatch",
                "status": "completed",
                "conclusion": "failure",
                "run_attempt": 1,
                "head_sha": sha,
            }
        if path.endswith("connected-candidate.yml"):
            return {"id": 45}
        if path.endswith("/approvals"):
            return [
                {
                    "state": "approved",
                    "user": {"login": "bikrade"},
                    "environments": [{"name": "connected"}],
                }
            ]
        assert path.endswith("/attempts/1/jobs")
        return {
            "jobs": [
                {"name": "simulation-before", "conclusion": "success"},
                {"name": "simulation-after", "conclusion": "success" if preserved else "failure"},
                {"name": "candidate", "conclusion": "failure"},
            ]
        }

    def command(*args: str) -> object:
        assert preserved and args[:4] == ("az", "deployment", "group", "show")
        assert "aurora-connected-operations-r123-1" in args
        error = {"code": provider_code, "message": "'containers[0].resources.cpu' was Float"}
        return {
            "properties": {
                "provisioningState": "Failed",
                "error": {"details": [error, error]},
            }
        }

    reviewed = []
    monkeypatch.setattr(candidate, "gh", gh)
    monkeypatch.setattr(candidate, "command", command)
    monkeypatch.setattr(candidate, "require_reviewed_source", reviewed.append)
    if not preserved:
        with pytest.raises(RuntimeError, match="preservation evidence"):
            candidate.failed_operations_build("123")
        assert not reviewed
    elif provider_code != "InvalidTemplate":
        with pytest.raises(RuntimeError, match="pre-migration"):
            candidate.failed_operations_build("123")
    else:
        assert candidate.failed_operations_build("123") == ("gha-123-1", sha)
        assert reviewed == [sha]


@pytest.mark.parametrize(
    "drift", ["none", "job-image", "execution-image", "extra", "missing", "still-running"]
)
def test_sql_recovery_accepts_only_the_exact_failed_job(
    monkeypatch: pytest.MonkeyPatch, drift: str
) -> None:
    registry = f"acrauroraconnected{SUFFIX}.azurecr.io"
    (first_run, first_execution), (second_run, second_execution) = candidate.SQL_FAILURES
    builds = {
        first_run: (f"gha-{first_run}-1", "a" * 40),
        second_run: (f"gha-{second_run}-1", "b" * 40),
    }
    images = {
        first_execution: f"{registry}/aurora-connected-api@sha256:{'c' * 64}",
        second_execution: f"{registry}/aurora-connected-api@sha256:{'d' * 64}",
    }
    image = images[second_execution]
    environment = f"{PROVIDERS}/Microsoft.App/managedEnvironments/cae-aurora-connected"

    def deployment(run_id: str) -> tuple[tuple[str, str], dict]:
        ref = images[dict(candidate.SQL_FAILURES)[run_id]]
        return builds[run_id], {
            "provisioningState": "Succeeded",
            "parameters": {"backendImage": {"value": ref}, "seedEmpty": {"value": True}},
        }

    jobs = {
        name: {
            "id": f"{PROVIDERS}/Microsoft.App/jobs/{name}",
            "tags": TAGS,
            "properties": {
                "environmentId": environment,
                "template": {
                    "containers": [{"image": "different" if drift == "job-image" else image}]
                },
            },
        }
        for name in candidate.OPERATIONS_JOBS
    }
    prior = [
        {
            "name": execution,
            "properties": {
                "status": "Running" if drift == "still-running" else "Failed",
                "template": {
                    "containers": [{"image": "different" if drift == "execution-image" else ref}]
                },
            },
        }
        for execution, ref in images.items()
    ]
    executions = {candidate.MIGRATION_JOB: prior, candidate.ACCEPTANCE_JOB: []}
    if drift == "extra":
        prior.append(prior[-1])
    if drift == "missing":
        prior.pop()
    old_build = (f"gha-{candidate.PREVIOUS_CPU_RUN}-1", "e" * 40)
    monkeypatch.setattr(candidate, "failed_candidate_operations", deployment)
    monkeypatch.setattr(candidate, "failed_operations_build", lambda _: old_build)
    monkeypatch.setattr(candidate, "job_executions", executions.__getitem__)
    foundation = {"registryLoginServer": registry, "environmentId": environment}
    if drift == "none":
        assert candidate.recover_failed_migration(second_run, jobs, foundation) == (
            (old_build, builds[first_run]),
            images,
        )
    else:
        with pytest.raises(RuntimeError, match="owned failed candidate|migration history"):
            candidate.recover_failed_migration(second_run, jobs, foundation)


@pytest.mark.parametrize(
    "status,repair", [("disabled", False), ("disabled", True), ("enabled", True)]
)
def test_registry_arm_policy_only_changes_for_reviewed_recovery(
    monkeypatch: pytest.MonkeyPatch, status: str, repair: bool
) -> None:
    registry = f"acrauroraconnected{SUFFIX}"
    initial_status = status
    writes = []

    def acr(*args: str) -> object:
        nonlocal status
        assert args[:4] == ("az", "acr", "config", "authentication-as-arm")
        assert args[5:9] == ("--resource-group", candidate.GROUP, "--registry", registry)
        if args[4] == "update":
            assert args[-2:] == ("--status", "enabled")
            status = "enabled"
            writes.append(args)
        return {"status": status}

    monkeypatch.setattr(candidate, "command", acr)
    if not repair:
        with pytest.raises(RuntimeError, match="must allow ARM tokens"):
            candidate.ensure_registry_pull_policy(registry, repair=repair)
    else:
        candidate.ensure_registry_pull_policy(registry, repair=repair)
        assert status == "enabled"
    assert len(writes) == int(repair and initial_status == "disabled")


@pytest.mark.parametrize("existing", ["missing", "owned", "other-target", "key-auth"])
def test_foundry_trace_connection_is_create_only_and_bound_to_owned_insights(
    monkeypatch: pytest.MonkeyPatch, existing: str
) -> None:
    target = publish_roles.TRACE_INSIGHTS_ID
    address = "InstrumentationKey=synthetic-test;IngestionEndpoint=https://example.invalid"
    properties = {
        "category": "AppInsights",
        "target": target,
        "authType": "ProjectManagedIdentity",
        "isSharedToAll": False,
        "metadata": {"ResourceId": target, "ApplicationInsightsConnectionString": address},
    }
    if existing == "key-auth":
        properties["authType"] = "ApiKey"
    if existing == "other-target":
        properties["target"] = target.replace("connected", "other")
    connection = {"id": publish_roles.TRACE_CONNECTION_ID, "properties": properties}
    attached = [] if existing == "missing" else [connection]
    writes: list[dict] = []

    def command(*args: str) -> object:
        if args[:4] == ("az", "resource", "show", "--ids"):
            assert args[4] == target
            return {
                "id": target,
                "location": LOCATION,
                "tags": TAGS,
                "properties": {"DisableLocalAuth": True, "ConnectionString": address},
            }
        if args[:4] == ("az", "rest", "--method", "get"):
            assert args[5].startswith(f"{publish_roles.TRACE_CONNECTIONS_URL}?")
            return {"value": attached}
        assert args[:4] == ("az", "rest", "--method", "put")
        assert existing == "missing" and not writes
        assert args[5].startswith(f"https://management.azure.com{connection['id']}?")
        assert "If-None-Match=*" in args and address not in "".join(args)
        body = json.loads(Path(args[args.index("--body") + 1][1:]).read_text())
        writes.append(body["properties"])
        attached.append({**connection, **body})
        return None

    monkeypatch.setattr(publish_roles, "command", command)
    if existing in {"other-target", "key-auth"}:
        with pytest.raises(RuntimeError, match="do not replace"):
            publish_roles.ensure_trace_connection()
        assert not writes
        return
    publish_roles.ensure_trace_connection()
    if existing == "missing":
        assert writes == [
            {**properties, "metadata": {**properties["metadata"], "ApiType": "Azure"}}
        ]
    else:
        assert not writes


def test_demo_access_does_not_redirect_simulation_or_reuse_an_approver() -> None:
    origin = "https://ca-aurora-connected-web.isolated.swedencentral.azurecontainerapps.io"
    assert redirect_uri(origin) == origin + "/redirect.html"
    with pytest.raises(ValueError, match="Connected HTTPS"):
        redirect_uri("https://ca-aurora-static.example.swedencentral.azurecontainerapps.io")
    with pytest.raises(ValueError, match="Connected HTTPS"):
        redirect_uri(origin + "/path?access=customer")
    user = uuid4()
    with pytest.raises(ValueError, match="distinct nonzero"):
        check_test_pair(user, user)
