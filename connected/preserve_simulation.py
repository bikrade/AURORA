"""Read-only release interlock for the independently deployed Simulation."""

import argparse
import hashlib
import json
import subprocess
import sys
from http.client import IncompleteRead
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
BASELINE = ROOT / "connected/simulation-baseline.json"
MAX_PUBLIC_BYTES = 4 * 1024 * 1024
DOWNLOAD_ATTEMPTS = 3


def check_source() -> None:
    baseline = json.loads(BASELINE.read_text())
    subprocess.run(
        [
            "git",
            "--no-pager",
            "diff",
            "--exit-code",
            "--name-only",
            baseline["source_commit"],
            "--",
            *baseline["protected_paths"],
        ],
        cwd=ROOT,
        check=True,
        timeout=30,
    )


def read_public_bytes(url: str) -> bytes:
    for attempt in range(1, DOWNLOAD_ATTEMPTS + 1):
        try:
            with urlopen(url, timeout=30) as response:
                if response.geturl() != url:
                    raise RuntimeError(f"STOP: Simulation redirected away from {url}.")
                body = response.read(MAX_PUBLIC_BYTES + 1)
                if len(body) > MAX_PUBLIC_BYTES:
                    raise RuntimeError(f"STOP: Simulation response exceeds the size limit: {url}.")
                length = response.headers.get("Content-Length")
                if length is not None:
                    expected = int(length)
                    if len(body) < expected:
                        raise IncompleteRead(body, expected - len(body))
                    if len(body) != expected:
                        raise RuntimeError(f"STOP: Simulation returned an invalid size: {url}.")
                return body
        except (IncompleteRead, TimeoutError) as error:
            print(
                f"Simulation download interrupted for {url} "
                f"(attempt {attempt}/{DOWNLOAD_ATTEMPTS}): {error}",
                file=sys.stderr,
                flush=True,
            )
    raise RuntimeError(f"STOP: Could not verify a complete Simulation response at {url}.")


def check_public() -> dict[str, str]:
    baseline = json.loads(BASELINE.read_text())
    origin = baseline["browser_baseline"]["origin"]
    for path, digest in baseline["public_sha256"].items():
        if hashlib.sha256(read_public_bytes(origin + path)).hexdigest() != digest:
            raise RuntimeError(f"STOP: Simulation public content differs at {path}.")
    if json.loads(read_public_bytes(f"{origin}/healthz")) != {
        "status": "ok",
        "component": "frontend",
    }:
        raise RuntimeError("STOP: Simulation process health no longer matches the baseline.")
    return {"origin": origin, "public_content": "matches"}


def check_live() -> dict[str, str]:
    expected = json.loads(BASELINE.read_text())["azure"]
    result = subprocess.run(
        [
            "az",
            "containerapp",
            "show",
            "--subscription",
            expected["subscription"],
            "--resource-group",
            expected["resource_group"],
            "--name",
            expected["app"],
            "--output",
            "json",
            "--query",
            "{revision:properties.latestReadyRevisionName,"
            "latest:properties.latestRevisionName,"
            "commit:tags.Commit,"
            "images:properties.template.containers[].image,"
            "environment:properties.managedEnvironmentId,"
            "identity:identity,ingress:properties.configuration.ingress}",
        ],
        check=True,
        capture_output=True,
        text=True,
        timeout=60,
    )
    live = json.loads(result.stdout)
    ingress = live["ingress"]
    checks = {
        "revision": live["revision"] == expected["revision"] == live["latest"],
        "commit": live["commit"] == json.loads(BASELINE.read_text())["source_commit"],
        "image": live["images"] == [expected["image"]],
        "environment": live["environment"].lower() == expected["environment"].lower(),
        "identity": live["identity"]["type"] == "UserAssigned"
        and {key.lower() for key in live["identity"]["userAssignedIdentities"]}
        == {expected["pull_identity"].lower()},
        "origin": ingress["fqdn"] == expected["hostname"],
        "ingress": ingress["external"] is True
        and ingress["allowInsecure"] is False
        and ingress["targetPort"] == 8080
        and ingress["traffic"] == [{"latestRevision": True, "weight": 100}]
        and not ingress.get("customDomains")
        and not ingress.get("ipSecurityRestrictions"),
    }
    failed = [name for name, passed in checks.items() if not passed]
    if failed:
        raise RuntimeError("STOP: Simulation baseline changed: " + ", ".join(failed))
    return {
        **check_public(),
        "revision": expected["revision"],
        "image": expected["image"],
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    checks = parser.add_mutually_exclusive_group()
    checks.add_argument(
        "--live", action="store_true", help="Compare ARM revision and public bytes."
    )
    checks.add_argument(
        "--public", action="store_true", help="Compare public bytes without Azure access."
    )
    args = parser.parse_args()
    check_source()
    if args.live:
        print(json.dumps(check_live(), sort_keys=True))
    elif args.public:
        print(json.dumps(check_public(), sort_keys=True))
    else:
        print("Simulation source and release controls match the frozen release.")


if __name__ == "__main__":
    main()
