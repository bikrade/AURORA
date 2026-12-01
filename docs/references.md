# Verified references

Retrieved 2026-12-01. Documentation describes the target, not proof of local SDK
compatibility. Dependency lockfiles are the selected executable version record.

- [Foundry hosted quickstart](https://learn.microsoft.com/en-us/azure/foundry/agents/quickstarts/quickstart-hosted-agent):
  azd >=1.27.1, official sample initialization, no guessed manifest.
- [Hosted CI/CD](https://learn.microsoft.com/en-us/azure/foundry/agents/quickstarts/set-up-cicd-hosted-agent):
  GitHub OIDC, Foundry extension, existing-infrastructure deployment and smoke.
- [Agent Framework Foundry provider](https://learn.microsoft.com/en-us/agent-framework/integrations/by-component/model-providers/microsoft-foundry):
  `Agent`, `FoundryChatClient`, typed native functions, runtime client lifecycle.
- [Framework hosting](https://learn.microsoft.com/en-us/azure/foundry/how-to/develop/framework-hosted-agents):
  `agent-framework-foundry-hosting`, Responses/Invocations protocol adapters.
- [Framework source](https://github.com/microsoft/agent-framework).
- [GitHub instructions](https://docs.github.com/en/copilot/how-tos/copilot-on-github/customize-copilot/add-custom-instructions/add-repository-instructions):
  `.instructions.md` YAML `applyTo` globs, repository-wide and AGENTS instructions.
- [Azure GitHub OIDC](https://learn.microsoft.com/en-us/azure/developer/github/connect-from-azure-openid-connect).
- [azd GitHub pipelines](https://learn.microsoft.com/en-us/azure/developer/azure-developer-cli/pipeline-github-actions).
- [Bicep GitHub Actions](https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/deploy-github-actions).

The local Foundry prerequisite script reports missing azd. Hosted tooling setup,
regional support and actual inference are not validated.
