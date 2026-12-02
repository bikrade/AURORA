"""Verify exact Azure revisions and their publicly served Connected artifact."""

import argparse
import json
import re
from datetime import datetime
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from connected.bootstrap import GROUP, LOCATION, TAGS, command
from connected.preserve_simulation import check_public, check_source

APPLICATIONS = {
    "frontend": "ca-aurora-connected-web",
    "api": "ca-aurora-connected-api",
    "worker": "ca-aurora-connected-worker",
}


def expect(condition: bool, detail: str) -> None:
    if not condition:
        raise RuntimeError(f"Connected activation verification failed: {detail}")


def same_origin_json(origin: str, path: str) -> dict:
    url = origin + path
    with urlopen(Request(url, headers={"Accept": "application/json"}), timeout=45) as response:
        expect(response.geturl() == url, f"{path} redirected away from the verified endpoint")
        data = json.loads(response.read(64 * 1024))
    expect(isinstance(data, dict), f"{path} did not return a JSON object")
    return data


def verify_build(candidate: dict, build: dict, config: dict, frontend_revision: str) -> None:
    expect(
        build.get("environment") == "connected"
        and build.get("verification") == "github-actions"
        and build.get("source_dirty") is False
        and all(
            build.get(field) == candidate[field]
            for field in ("version", "build_id", "commit", "source_ref")
        ),
        "the visible artifact does not match the exact build provenance",
    )
    expect(
        config.get("environment") == "connected"
        and config.get("revision") == frontend_revision
        and config.get("tenantId") == candidate["tenant"]
        and config.get("clientId") == candidate["spa"]
        and config.get("scope") == f"api://{candidate['audience']}/access_as_user",
        "runtime identity or serving revision does not match Azure",
    )


def verify_candidate(candidate: dict) -> dict:
    expect(
        set(candidate["images"]) == set(APPLICATIONS)
        and re.fullmatch(r"[a-f0-9]{40}", candidate["commit"]) is not None
        and re.fullmatch(r"gha-[1-9]\d*-[1-9]\d*", candidate["build_id"]) is not None
        and re.fullmatch(r"aurora-connected-apps-[a-z0-9-]+", candidate["arm_deployment"])
        is not None,
        "invalid immutable candidate receipt",
    )
    registry = command(
        "az",
        "acr",
        "show",
        "--resource-group",
        GROUP,
        "--name",
        candidate["registry"],
        "--query",
        "{loginServer:loginServer,tags:tags}",
        "--output",
        "json",
    )
    expect(
        all(registry["tags"].get(key) == value for key, value in TAGS.items()), "unowned registry"
    )
    revisions: dict[str, str] = {}
    origin = ""
    for component, name in APPLICATIONS.items():
        expected = candidate["images"][component]
        expect(
            re.fullmatch(
                re.escape(registry["loginServer"])
                + r"/aurora-connected-(web|api)@sha256:[a-f0-9]{64}",
                expected,
            )
            is not None,
            f"{component} does not name an immutable Connected registry image",
        )
        app = command(
            "az",
            "containerapp",
            "show",
            "--resource-group",
            GROUP,
            "--name",
            name,
            "--output",
            "json",
        )
        props = app["properties"]
        expected_revision = f"{name}--{candidate['revision_suffix']}"
        expect(
            all(app["tags"].get(key) == value for key, value in TAGS.items())
            and app["tags"].get("Commit") == candidate["commit"]
            and props["provisioningState"] == "Succeeded"
            and props["latestReadyRevisionName"] == props["latestRevisionName"] == expected_revision
            and [container["image"] for container in props["template"]["containers"]] == [expected],
            f"{component} does not serve the expected ready revision and digest",
        )
        ingress = props["configuration"].get("ingress")
        if component == "frontend":
            expect(
                ingress is not None
                and ingress["external"]
                and not ingress["allowInsecure"]
                and len(ingress["traffic"]) == 1
                and ingress["traffic"][0].get("weight") == 100
                and (
                    ingress["traffic"][0].get("latestRevision")
                    or ingress["traffic"][0].get("revisionName") == expected_revision
                )
                and re.fullmatch(
                    r"ca-aurora-connected-web\.[a-z0-9-]+\.swedencentral\.azurecontainerapps\.io",
                    ingress["fqdn"],
                )
                is not None,
                "public HTTPS routing is not pinned to the intended Connected revision",
            )
            origin = "https://" + ingress["fqdn"]
        elif component == "api":
            expect(ingress is not None and ingress["external"] is False, "API ingress is public")
        else:
            expect(ingress is None, "worker has ingress enabled")
        revisions[component] = expected_revision
    deploy = command(
        "az",
        "deployment",
        "group",
        "show",
        "--resource-group",
        GROUP,
        "--name",
        candidate["arm_deployment"],
        "--output",
        "json",
    )["properties"]
    expect(
        deploy["provisioningState"] == "Succeeded"
        and deploy["parameters"]["commit"]["value"] == candidate["commit"]
        and deploy["parameters"]["revisionSuffix"]["value"] == candidate["revision_suffix"]
        and deploy["outputs"]["url"]["value"] == origin,
        "ARM did not record this exact successful activation",
    )
    timestamp = datetime.fromisoformat(deploy["timestamp"].replace("Z", "+00:00"))
    expect(timestamp.tzinfo is not None, "ARM did not return a deployment timestamp")
    verify_build(
        candidate,
        same_origin_json(origin, "/build.json"),
        same_origin_json(origin, "/runtime.json"),
        revisions["frontend"],
    )
    try:
        same_origin_json(origin, "/api/me")
    except HTTPError as error:
        expect(error.code == 401, "anonymous API must return 401, not a cloud dependency failure")
    else:
        raise RuntimeError("Connected API did not refuse anonymous access.")
    return {
        "origin": origin,
        "region": LOCATION,
        "commit": candidate["commit"],
        "build_id": candidate["build_id"],
        "serving_revisions": revisions,
        "images": candidate["images"],
        "arm_deployed_at": timestamp.isoformat(),
        "verified": "artifact-routing-anonymous-refusal",
        "cloud_business_acceptance": False,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("candidate_receipt", type=Path)
    args = parser.parse_args()
    check_source()
    check_public()
    result = verify_candidate(json.loads(args.candidate_receipt.read_text()))
    check_public()
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
