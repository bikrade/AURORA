"""Verify and create only the isolated Connected resource-group spending alert."""

import argparse
import json
import os
import re
import subprocess
from datetime import UTC, datetime
from pathlib import Path
from tempfile import TemporaryDirectory

from connected.azure import require_workflow
from connected.bootstrap import GROUP, SCOPE, CommandError, az
from connected.preserve_simulation import ROOT, check_public

BUDGET_NAME = "aurora-connected-monthly"
BUDGET_TYPE = "Microsoft.Consumption/budgets"
BUDGET_ID = f"{SCOPE}/providers/{BUDGET_TYPE}/{BUDGET_NAME}"
THRESHOLDS = {
    "Actual50": (50, "Actual"),
    "Actual80": (80, "Actual"),
    "Actual100": (100, "Actual"),
    "Forecast100": (100, "Forecasted"),
}


def verify_usd(result: dict) -> None:
    usage = result.get("properties") or {}
    columns = [field["name"] for field in usage.get("columns", [])]
    rows = usage.get("rows", [])
    if "Currency" not in columns or not rows or usage.get("nextLink"):
        raise RuntimeError("Azure did not return complete billing currency evidence for Connected.")
    index = columns.index("Currency")
    if any(len(row) <= index or row[index] != "USD" for row in rows):
        raise RuntimeError("Connected budget must not substitute a different billing currency.")


def verify_one_create(changes: list[dict]) -> None:
    proposed = [
        (change["changeType"], change["resourceId"].lower())
        for change in changes
        if change["changeType"] not in ("Ignore", "NoChange")
    ]
    if proposed != [("Create", BUDGET_ID.lower())]:
        raise RuntimeError("Budget What-If must contain only the exact Connected alert create.")


def verify_existing(budget: dict, contact: str) -> None:
    properties = budget["properties"]
    alerts = properties.get("notifications") or {}
    if (
        budget["id"].lower() != BUDGET_ID.lower()
        or properties["amount"] != 500
        or properties["category"] != "Cost"
        or properties["timeGrain"] != "Monthly"
        or properties.get("filter")
        or set(alerts) != set(THRESHOLDS)
        or any(
            item.get("enabled") is not True
            or item["operator"] != "GreaterThanOrEqualTo"
            or (item["threshold"], item["thresholdType"]) != THRESHOLDS[name]
            or item["contactEmails"] != [contact]
            or item.get("contactGroups")
            or item.get("contactRoles")
            for name, item in alerts.items()
        )
    ):
        raise RuntimeError(
            "Existing budget differs from the reviewed scope; it was not overwritten."
        )


def configure() -> dict:
    sha = require_workflow()
    contact = os.environ.get("AURORA_BUDGET_ALERT_CONTACT", "")
    if len(contact) > 254 or not re.fullmatch(
        r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}", contact
    ):
        raise RuntimeError(
            "Set the approved internal Connected alert recipient as a protected secret."
        )
    check_public()
    query = {
        "type": "ActualCost",
        "timeframe": "MonthToDate",
        "dataset": {
            "granularity": "None",
            "aggregation": {"totalCost": {"name": "PreTaxCost", "function": "Sum"}},
        },
    }
    verify_usd(
        az(
            "rest",
            "--method",
            "post",
            "--url",
            f"https://management.azure.com{SCOPE}/providers/Microsoft.CostManagement/query"
            "?api-version=2025-03-01",
            "--body",
            json.dumps(query),
        )
    )
    budget_url = (
        f"https://management.azure.com{SCOPE}/providers/{BUDGET_TYPE}?api-version=2024-08-01"
    )
    existing = az("rest", "--method", "get", "--url", budget_url)
    if existing.get("nextLink"):
        raise RuntimeError("The complete group budget inventory must be checked before release.")
    matches = [item for item in existing["value"] if item["name"] == BUDGET_NAME]
    if len(matches) > 1:
        raise RuntimeError("Ambiguous Connected group budget inventory.")
    if matches:
        verify_existing(matches[0], contact)
        created = False
    else:
        month = datetime.now(UTC).replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        end = month.replace(year=month.year + 1)
        with TemporaryDirectory(prefix="aurora-connected-budget-") as directory:
            path = Path(directory)
            parameters = path / "parameters.json"
            template = path / "budget.json"
            parameters.write_text(
                json.dumps(
                    {
                        "$schema": "https://schema.management.azure.com/schemas/2019-04-01/deploymentParameters.json#",
                        "contentVersion": "1.0.0.0",
                        "parameters": {
                            "alertContact": {"value": contact},
                            "monthStart": {"value": month.isoformat()},
                            "periodEnd": {"value": end.isoformat()},
                        },
                    }
                )
            )
            subprocess.run(
                [
                    "az",
                    "bicep",
                    "build",
                    "--file",
                    str(ROOT / "infra/connected/budget.bicep"),
                    "--outfile",
                    str(template),
                ],
                check=True,
                timeout=120,
            )
            args = (
                "--resource-group",
                GROUP,
                "--template-file",
                str(template),
                "--parameters",
                f"@{parameters}",
                "--name",
                f"aurora-connected-budget-{sha[:12]}",
            )
            try:
                az("deployment", "group", "validate", *args)
                verify_one_create(
                    az(
                        "deployment",
                        "group",
                        "what-if",
                        *args,
                        "--no-pretty-print",
                    )["changes"]
                )
                response = az("deployment", "group", "create", *args, "--mode", "Incremental")
                if response["properties"]["provisioningState"] != "Succeeded":
                    raise RuntimeError(
                        "Azure did not report a successful Connected budget deployment."
                    )
            except CommandError as error:
                # The provider can return the notification recipient in its diagnostics.
                raise RuntimeError(str(error).replace(contact, "[alert-contact]")) from None
        observed = az(
            "rest",
            "--method",
            "get",
            "--url",
            f"https://management.azure.com{BUDGET_ID}?api-version=2024-08-01",
        )
        verify_existing(observed, contact)
        created = True
    check_public()
    return {
        "id": BUDGET_ID,
        "currency": "USD",
        "monthly_amount": 500,
        "created": created,
        "thresholds": THRESHOLDS,
        "delivery_verified": False,
        "spending_cap": False,
        "excludes": "charges outside the isolated group, including adopted Foundry account charges",
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--receipt", required=True, type=Path)
    args = parser.parse_args()
    result = json.dumps(configure(), indent=2)
    args.receipt.write_text(result)
    print(result)


if __name__ == "__main__":
    main()
