# Coding agent onboarding

- Read `bootstrap.md`, `docs/progress.md` and relevant `docs/decisions/` first.
- Check `docs/aurora-2.0-modernization.md` for current phase boundaries and gates.
- Read `design.md` before UI changes and `docs/deployment.md` before cloud work.
- Inspect existing implementations and preserve working functionality.
- Keep financial arithmetic and authorization deterministic and server-side.
- Never replace connected inference with fake responses. Explicit Simulation mode
  uses visibly labeled browser data/tool/agent stubs; see ADR-009.
- Use typed tools over shared domain services; model output is untrusted.
- Run relevant tests, update progress/docs and report only executed results.
- Never commit credentials, expose chain-of-thought or bypass security/approval.
- GitHub Actions owns normal Azure deployment; billable scope needs approval.
- Do not create a remote repository without the user's explicit approval.
- If you are in VS Code, read the vscode-microsoft-foundry skill first.
