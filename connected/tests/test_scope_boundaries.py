import json
from pathlib import Path
from uuid import uuid4

import pytest

from connected import publish_roles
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
