import argparse
import math
import random
from datetime import datetime, timedelta

from faker import Faker
from sqlalchemy import insert, select
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

from aurora import models as m
from aurora.config import settings

REFERENCE_DATE = datetime(2026, 12, 1)
CONTRACT_END = datetime(2035, 1, 1)
COUNTRIES = [
    ("SG", "Singapore"),
    ("MY", "Malaysia"),
    ("ID", "Indonesia"),
    ("TH", "Thailand"),
    ("VN", "Vietnam"),
    ("PH", "Philippines"),
]


def seed(session: Session) -> bool:
    if session.scalar(select(m.Country.id).limit(1)) is not None:
        return False
    rng = random.Random(20261201)
    fake = Faker("en_US")
    fake.seed_instance(20261201)
    session.add_all(
        m.Country(id=i, code=code, name=name) for i, (code, name) in enumerate(COUNTRIES, 1)
    )
    session.flush()
    session.add_all(
        m.Store(id=i, country_id=(i - 1) // 5 + 1, name=f"{COUNTRIES[(i - 1) // 5][1]} Store {i}")
        for i in range(1, 31)
    )
    session.add_all(
        m.Warehouse(id=i, country_id=i, name=f"{name} Distribution Centre")
        for i, (_, name) in enumerate(COUNTRIES, 1)
    )
    categories = ["Electronics", "Home & Living", "Personal Care", "Grocery", "Lifestyle"]
    products = []
    for i in range(1, 501):
        price = rng.randint(12, 220) * 100
        products.append(
            m.Product(
                id=i,
                sku=f"AUR-{i:04d}",
                name="Aurora Smart Air Purifier"
                if i == 1
                else f"{categories[i % 5]} Collection {i:03d}",
                category=categories[i % 5],
                price_cents=12000 if i == 1 else price,
                cost_cents=7000 if i == 1 else price * rng.randint(48, 76) // 100,
            )
        )
    session.add_all(products)
    supplier_names = {
        1: "Mekong Manufacturing",
        2: "Straits Supply Partners",
        3: "Siam Distribution Group",
        4: "Nusantara Wholesale",
    }
    for i in range(1, 51):
        session.add(
            m.Supplier(
                id=i,
                country_id={1: 5, 2: 2, 3: 4, 4: 3}.get(i, (i - 1) % 6 + 1),
                name=supplier_names.get(i, fake.company()),
                approved=True,
                restricted=i == 50,
                reliability_bps={1: 9500, 2: 9800, 3: 9600, 4: 9200}.get(
                    i, rng.randint(8500, 9900)
                ),
                capacity=10000,
            )
        )
    session.add_all(
        m.Customer(id=i, country_id=(i - 1) % 6 + 1, label=f"Synthetic customer {i:05d}")
        for i in range(1, 5001)
    )
    session.flush()
    for i in range(1, 51):
        session.add(
            m.SupplierContract(
                id=i,
                supplier_id=i,
                valid_until=CONTRACT_END,
                terms="Synthetic contract. Net 30. Approved products only. USD settlement.",
            )
        )
        session.add(m.SupplierPerformance(id=i, supplier_id=i, on_time_bps=rng.randint(8700, 9950)))
        session.add(m.SupplierProduct(supplier_id=i, product_id=1))
    for warehouse in range(1, 7):
        for product in products:
            session.add(
                m.Inventory(
                    warehouse_id=warehouse,
                    product_id=product.id,
                    quantity=150
                    if product.id == 1 and warehouse in {1, 2}
                    else rng.randint(60, 700),
                )
            )
    session.add_all(
        [
            m.Forecast(country_id=1, product_id=1, daily_quantity=50),
            m.Forecast(country_id=2, product_id=1, daily_quantity=50),
            m.Budget(
                id=1, name="Asia emergency procurement", allocated_cents=20000000, reserved_cents=0
            ),
        ]
    )
    for i, (supplier, cost, days) in enumerate(
        [(2, 4200000, 2), (3, 3800000, 5), (4, 3500000, 8), (50, 3000000, 2)], 1
    ):
        session.add(
            m.Quote(
                id=i,
                supplier_id=supplier,
                product_id=1,
                quantity=1100,
                total_cents=cost,
                lead_days=days,
                valid_until=CONTRACT_END,
            )
        )
    policies = [
        ("AUTO_5000", "Up to USD 5,000 within budget may execute autonomously."),
        ("MANAGER_5000", "Above USD 5,000 requires manager approval."),
        ("EXECUTIVE_25000", "Above USD 25,000 requires executive approval."),
        ("SUPPLIER_APPROVED", "Supplier must be approved."),
        ("SUPPLIER_RESTRICTED", "Restricted suppliers are denied."),
        ("CONTRACT_VALID", "Supplier contract must be valid at execution."),
        ("CAPACITY", "Supplier capacity must cover the proposed quantity."),
        ("BUDGET", "Available procurement budget must cover the exact amount."),
        ("INVENTORY", "Negative inventory is prohibited."),
        ("APPROVAL_BOUND", "Approval binds exact parameters and expires."),
    ]
    session.add_all(
        m.Policy(id=i, code=code, description=text) for i, (code, text) in enumerate(policies, 1)
    )
    session.flush()
    sales = []
    for i in range(1, 50001):
        product = products[rng.randrange(500)]
        day = rng.randrange(180)
        seasonal = 1 + 0.3 * math.sin(day / 180 * math.tau)
        quantity = max(1, round(rng.randint(1, 4) * seasonal))
        sales.append(
            {
                "id": i,
                "store_id": rng.randint(1, 30),
                "product_id": product.id,
                "customer_id": rng.randint(1, 5000),
                "occurred_at": REFERENCE_DATE - timedelta(days=day, hours=rng.randint(0, 23)),
                "quantity": quantity,
                "revenue_cents": product.price_cents * quantity,
                "cost_cents": product.cost_cents * quantity,
            }
        )
    session.execute(insert(m.Sale), sales)
    for i in range(1, 2001):
        order_id = f"SEED-PO-{i:05d}"
        session.add(
            m.PurchaseOrder(
                id=order_id,
                supplier_id=1 if i == 1 else rng.randint(1, 49),
                total_cents=7700000 if i == 1 else rng.randint(10000, 2000000),
                status="DELAYED" if i == 1 else "RECEIVED",
                created_at=REFERENCE_DATE - timedelta(days=rng.randint(1, 180)),
            )
        )
    session.flush()
    session.add_all(
        m.OrderItem(
            order_id=f"SEED-PO-{i:05d}",
            product_id=1 if i == 1 else rng.randint(1, 500),
            quantity=1100 if i == 1 else rng.randint(10, 100),
        )
        for i in range(1, 2001)
    )
    session.commit()
    return True


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed isolated synthetic AURORA data.")
    parser.add_argument("--reset", action="store_true")
    parser.add_argument("--confirm", default="")
    args = parser.parse_args()
    config = settings()
    if (
        config.environment != "local"
        or config.data_source != "synthetic"
        or make_url(config.database_url).get_backend_name() != "sqlite"
    ):
        parser.error("Seeding requires a local SQLite database with synthetic data.")
    if args.reset and args.confirm != "AURORA_LOCAL_RESET":
        parser.error("Reset requires --confirm AURORA_LOCAL_RESET")

    from aurora.db import SessionFactory, engine

    if args.reset:
        m.Base.metadata.drop_all(engine)
        m.Base.metadata.create_all(engine)
    with SessionFactory() as session:
        created = seed(session)
    print(
        "Seeded synthetic enterprise." if created else "Existing enterprise preserved; no changes."
    )


if __name__ == "__main__":
    main()
