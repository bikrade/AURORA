from aurora import models as m
from aurora.security import Principal
from aurora.seed import seed
from aurora.services import activate, analysis
from sqlalchemy import func, select
from sqlalchemy.orm import Session

ADMIN = Principal("test-admin", "Administrator")


def test_seed_exact_cardinality_and_idempotency(db: Session) -> None:
    expected = {
        m.Country: 6,
        m.Store: 30,
        m.Warehouse: 6,
        m.Supplier: 50,
        m.Product: 500,
        m.Customer: 5000,
        m.Sale: 50000,
        m.PurchaseOrder: 2000,
        m.SupplierContract: 50,
        m.Policy: 10,
    }
    for model, count in expected.items():
        assert db.scalar(select(func.count()).select_from(model)) == count
    assert seed(db) is False
    assert db.scalar(select(func.count()).select_from(m.Sale)) == 50000


def test_financial_tradeoff_uses_total_impact_not_lowest_price(db: Session) -> None:
    incident = activate(db, "financial-test-event", ADMIN)
    result = analysis(db, incident)
    assert [market["coverage_days"] for market in result["markets"]] == ["3.00", "3.00"]
    assert result["at_risk_cents"] == 13200000
    options = {option["quote_id"]: option for option in result["options"]}
    assert options[1]["business_cost_cents"] == 4200000
    assert options[2]["business_cost_cents"] == 6200000
    assert options[3]["business_cost_cents"] == 9500000
    assert result["recommended_quote_id"] == 1
    assert options[4]["eligible"] is False


def test_repeated_event_returns_same_durable_incident(db: Session) -> None:
    first = activate(db, "duplicate-event-test", ADMIN)
    second = activate(db, "duplicate-event-test", ADMIN)
    assert first.id == second.id
    assert db.scalar(select(func.count()).select_from(m.Workflow)) == 1
