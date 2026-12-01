# ADR-004: Enterprise persistence
Status: Accepted.

Context: Local tests must be fast; deployed financial state must be relational.
Decision: SQLAlchemy 2, Alembic, SQLite locally and Entra-authenticated Azure SQL
in cloud. Integer USD cents, check constraints, foreign keys and conditional writes.
Alternatives: Cosmos DB (not required), float money (rounding ambiguity).
Rationale: Transactional budget/order/approval/outbox consistency.
Consequences: SQLite is not a substitute for Azure SQL isolation tests. Seed and
reset are explicit isolated operations; historical migrations stay immutable.
