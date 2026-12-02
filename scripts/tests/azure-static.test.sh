#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/../.."

az() {
  case "$1 $2 ${3:-}" in
    "account show "*) printf '%s\n' '{"id":"test-subscription","tenantId":"test-tenant"}' ;;
    "rest "*) printf 'Enabled\n' ;;
    "group show "*) printf '%s\n' '{"location":"swedencentral","tags":{"Project":"AURORA","ManagedBy":"GitHubActions"}}' ;;
    "provider show "*) printf 'Registered\n' ;;
    "deployment group list")
      if [[ "$TEST_ARM_PREVIOUS" == Running ]]; then
        printf '%s\n' '[{"provisioningState":"Running","parameters":{"location":{"value":"swedencentral"},"owner":{"value":"bikrade"}}}]'
      else
        printf '[]\n'
      fi
      ;;
    "deployment group validate") [[ "$TEST_ARM_PREVIOUS" != Running ]] ;;
    "deployment group what-if") printf '%s\n' '{"changes":[{"changeType":"Create"}]}' ;;
    "deployment group create")
      [[ "$TEST_ARM_PREVIOUS" != Running && " $* " == *" --mode Incremental --no-wait "* ]]
      ;;
    "deployment group show") printf '%s\n' "$TEST_ARM_STATE" ;;
    "deployment operation group")
      if [[ "$TEST_ARM_STATE" == Running ]]; then
        printf '%s\n' '[{"properties":{"targetResource":{"resourceName":"test-registry"},"provisioningOperation":"Create","provisioningState":"Running","statusCode":"Forbidden","statusMessage":{"error":{"code":"AuthorizationFailed"}}}}]'
      else
        printf '%s\n' '[{"properties":{"targetResource":{"resourceName":"test-registry"},"provisioningOperation":"Create","provisioningState":"Succeeded","statusCode":"OK"}}]'
      fi
      ;;
    *) printf 'Unexpected Azure CLI command in test: %s\n' "$*" >&2; return 1 ;;
  esac
}
sleep() { printf 'Unexpected polling delay in test: %s\n' "$*" >&2; return 1; }
export -f az sleep

run_provision() {
  TEST_ARM_PREVIOUS=$1 TEST_ARM_STATE=$2 \
  GITHUB_ACTIONS=true GITHUB_REF=refs/heads/main AURORA_DEPLOYMENT_PROFILE=static-demo \
  AURORA_STATIC_APPROVAL=test-change APPROVAL_REFERENCE=test-change \
  AZURE_SUBSCRIPTION_ID=test-subscription AZURE_TENANT_ID=test-tenant \
  AZURE_ENV_NAME=aurora-dev AZURE_RESOURCE_GROUP=test-group AZURE_LOCATION=swedencentral \
  AURORA_OWNER=bikrade bash scripts/azure-static.sh provision
}

log=$(run_provision NotStarted Succeeded)
grep -Fq 'Submitting the incremental foundation deployment' <<<"$log"
grep -Fq 'aurora-static-foundation: Succeeded' <<<"$log"

log=$(run_provision Running Succeeded)
grep -Fq 'no new deployment submitted' <<<"$log"
grep -Fq 'aurora-static-foundation: Succeeded' <<<"$log"

if log=$(run_provision Running Running 2>&1); then
  printf 'Provisioning accepted a forbidden ARM operation.\n' >&2
  exit 1
fi
grep -Fq $'test-registry\tCreate\tRunning\tForbidden\tAuthorizationFailed' <<<"$log"
grep -Fq 'Fix the missing permission and inspect the existing deployment' <<<"$log"
printf 'Static foundation provisioning tests passed.\n'
