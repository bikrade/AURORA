---
applyTo: "backend/**,simulation/**,migrations/**"
---
Read `bootstrap.md` and relevant ADRs. Use Pydantic boundaries and SQLAlchemy
transactions. Store cents as integers. Add Alembic migrations for schema changes.
Test SQLite locally; do not infer Azure SQL concurrency from SQLite behavior.
