import pytest

from connected import budget


@pytest.mark.parametrize("rows", [[], [[0, "EUR"]], [[0, "USD"], [0, "SEK"]], [[0]]])
def test_unproven_usd_refuses_the_budget_before_reading_or_writing_other_resources(
    monkeypatch: pytest.MonkeyPatch,
    rows: list[list],
) -> None:
    monkeypatch.setattr(budget, "require_workflow", lambda: "a" * 40)
    monkeypatch.setattr(budget, "check_public", lambda: None)
    monkeypatch.setenv("AURORA_BUDGET_ALERT_CONTACT", "budget-test@example.org")
    calls = []

    def az(*args):
        calls.append(args)
        assert args[:3] == ("rest", "--method", "post")
        return {
            "properties": {
                "columns": [{"name": "PreTaxCost"}, {"name": "Currency"}],
                "rows": rows,
            }
        }

    monkeypatch.setattr(budget, "az", az)
    with pytest.raises(RuntimeError, match="billing currency"):
        budget.configure()
    assert len(calls) == 1


def test_preview_only_allows_the_single_isolated_alert() -> None:
    exact = {"resourceId": budget.BUDGET_ID, "changeType": "Create"}
    budget.verify_one_create([exact])
    unrelated = {
        "resourceId": budget.BUDGET_ID.replace("rg-aurora-connected", "rg-aurora-dev"),
        "changeType": "Create",
    }
    for rejected in ([unrelated], [exact, unrelated], [{**exact, "changeType": "Modify"}]):
        with pytest.raises(RuntimeError, match="exact Connected alert create"):
            budget.verify_one_create(rejected)


def test_budget_does_not_overwrite_existing_recipients_or_thresholds() -> None:
    recipient = "budget-test@example.org"
    configuration = {
        "id": budget.BUDGET_ID,
        "properties": {
            "amount": 500,
            "category": "Cost",
            "timeGrain": "Monthly",
            "notifications": {
                name: {
                    "enabled": True,
                    "operator": "GreaterThanOrEqualTo",
                    "threshold": threshold,
                    "thresholdType": kind,
                    "contactEmails": [recipient],
                }
                for name, (threshold, kind) in budget.THRESHOLDS.items()
            },
        },
    }
    budget.verify_existing(configuration, recipient)
    with pytest.raises(RuntimeError, match="was not overwritten"):
        budget.verify_existing(configuration, "different-test-recipient@example.org")
    configuration["properties"]["amount"] = 750
    with pytest.raises(RuntimeError, match="was not overwritten"):
        budget.verify_existing(configuration, recipient)
