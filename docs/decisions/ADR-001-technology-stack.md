# ADR-001: Technology stack
Status: Accepted for local implementation; cloud subject to preflight.

Context: Need a real retail enterprise demonstrator, not a chatbot dashboard.
Decision: Python 3.13/FastAPI/SQLAlchemy and React/TypeScript/Vite; Microsoft
Agent Framework and Foundry for real inference. Lock executable dependencies.
Alternatives: Streamlit/Gradio (insufficient product UX), custom agent framework
(unnecessary maintenance).
Rationale: Strong typed boundaries and dedicated frontend quality.
Consequences: Two build ecosystems and explicit API contract generation.
