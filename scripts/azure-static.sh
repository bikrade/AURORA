#!/usr/bin/env bash
set -euo pipefail

die() { printf '%s\n' "$*" >&2; exit 1; }
cd "$(dirname "$0")/.."

operation=${1:-}
case "$operation" in
  compile)
    az bicep build --file infra/main.bicep --stdout >/dev/null
    az bicep build --file infra/modules/static-frontend.bicep --stdout >/dev/null
    exit 0
    ;;
  preflight | provision | deploy) ;;
  *) die "Usage: $0 compile|preflight|provision|deploy" ;;
esac

if [[ "$operation" != preflight ]]; then
  [[ "${GITHUB_ACTIONS:-}" == true && "${GITHUB_REF:-}" == refs/heads/main ]] \
    || die "Azure writes must run from the protected GitHub dev workflow on main."
  [[ -n "${AURORA_STATIC_APPROVAL:-}" && "${AURORA_STATIC_APPROVAL}" == "${APPROVAL_REFERENCE:-}" ]] \
    || die "Set the approved Static Demo reference in the protected dev environment and supply it when dispatching."
  [[ "${AURORA_DEPLOYMENT_PROFILE:-}" == static-demo ]] \
    || die "Only the Static Demo profile is implemented. No Connected workload can be provisioned by this script."
fi
: "${AZURE_ENV_NAME:?Set the approved environment name}"
[[ "$AZURE_ENV_NAME" == aurora-dev ]] || die "Only the isolated aurora-dev environment is supported."

: "${AZURE_SUBSCRIPTION_ID:?Set the approved Azure subscription}"
: "${AZURE_TENANT_ID:?Set the approved Azure tenant}"
: "${AZURE_RESOURCE_GROUP:?Set the existing, dedicated AURORA resource group}"
: "${AZURE_LOCATION:?Set the approved Azure region}"
: "${AURORA_OWNER:?Set the accountable resource owner}"
[[ "$AZURE_LOCATION" =~ ^[a-z0-9]+$ ]] || die "Invalid Azure location."

context=$(az account show --subscription "$AZURE_SUBSCRIPTION_ID" --output json)
jq -e --arg subscription "$AZURE_SUBSCRIPTION_ID" --arg tenant "$AZURE_TENANT_ID" \
  '.id == $subscription and .tenantId == $tenant' <<<"$context" >/dev/null \
  || die "Azure subscription or tenant does not match the approved scope."
state=$(az rest --subscription "$AZURE_SUBSCRIPTION_ID" --method get \
  --url "https://management.azure.com/subscriptions/$AZURE_SUBSCRIPTION_ID?api-version=2022-12-01" \
  --query state --output tsv)
[[ "$state" == Enabled ]] || die "Azure must report the approved subscription as Enabled."
group=$(az group show --subscription "$AZURE_SUBSCRIPTION_ID" --name "$AZURE_RESOURCE_GROUP" --output json)
jq -e --arg location "$AZURE_LOCATION" \
  '.location == $location and .tags.Project == "AURORA" and .tags.ManagedBy == "GitHubActions"' \
  <<<"$group" >/dev/null || die "The group must be dedicated to AURORA, tagged for GitHub Actions and in the approved region."
for provider in Microsoft.App Microsoft.ContainerRegistry Microsoft.ManagedIdentity; do
  state=$(az provider show --subscription "$AZURE_SUBSCRIPTION_ID" --namespace "$provider" --query registrationState --output tsv)
  [[ "$state" == Registered ]] || die "$provider is not registered. Ask the subscription administrator to review it."
done

scope=(--subscription "$AZURE_SUBSCRIPTION_ID" --resource-group "$AZURE_RESOURCE_GROUP" --only-show-errors)
foundation_name=aurora-static-foundation
foundation=("${scope[@]}" --template-file infra/main.bicep --parameters "location=$AZURE_LOCATION" "owner=$AURORA_OWNER")

check_plan() {
  printf 'Validating the ARM template.\n'
  az deployment group validate "$@" --output none
  printf 'Previewing the incremental ARM deployment.\n'
  local plan
  plan=$(az deployment group what-if "$@" --no-pretty-print --result-format ResourceIdOnly --output json)
  jq -e '(.changes | type == "array") and (.changes | all(.changeType != "Delete" and .changeType != "Unsupported"))' \
    <<<"$plan" >/dev/null || die "The deployment preview contains unsupported or destructive changes."
  jq '.changes | group_by(.changeType) | map({change: .[0].changeType, count: length})' <<<"$plan"
}

wait_for_foundation() {
  local deadline=$((SECONDS + 45 * 60)) state operations
  while (( SECONDS < deadline )); do
    state=$(az deployment group show "${scope[@]}" --name "$foundation_name" --query properties.provisioningState --output tsv)
    operations=$(az deployment operation group list "${scope[@]}" --name "$foundation_name" --output json)
    printf '[%s] %s: %s\n' "$(date -u '+%Y-%m-%dT%H:%M:%SZ')" "$foundation_name" "$state"
    jq -r '.[] | .properties | [
      (.targetResource.resourceName // "-"), .provisioningOperation, .provisioningState,
      (.statusCode // "-"), ((.statusMessage | objects | .error.code) // "-")
    ] | @tsv' <<<"$operations"
    case "$state" in
      Succeeded) return 0 ;;
      Accepted | Running | Creating | Updating) ;;
      Failed | Canceled) die "ARM foundation deployment ended in $state. Check its deployment operations." ;;
      *) die "Unexpected ARM foundation state: $state." ;;
    esac
    if jq -e 'any(.[] | .properties; .statusCode == "Forbidden" or (.statusMessage | objects | .error.code == "AuthorizationFailed"))' \
      <<<"$operations" >/dev/null; then
      die "ARM reported a forbidden foundation operation. Fix the missing permission and inspect the existing deployment before retrying."
    fi
    sleep 30
  done
  die "Stopped waiting after 45 minutes. Azure may still be running; inspect the existing deployment before retrying."
}

smoke_static_url() {
  local url=$1 path api_status
  curl --fail --silent --show-error --retry 8 --retry-all-errors --retry-delay 3 --max-time 10 "$url/healthz" \
    | jq -e '.status == "ok" and .component == "frontend"' >/dev/null
  for path in / /readiness /architecture/microsoft-ecosystem; do
    curl --fail --silent --show-error --max-time 10 "$url$path" | grep '<div id="root">' >/dev/null
  done
  api_status=$(curl --silent --show-error --max-time 10 --output /dev/null --write-out '%{http_code}' "$url/api/readiness")
  [[ "$api_status" == 503 ]] || die "Static hosting must refuse backend calls."
}

if [[ "$operation" == preflight ]]; then
  check_plan "${foundation[@]}"
  printf 'Read-only ARM preview completed for the Static Demo foundation. No resources created.\n'
  exit 0
fi

if [[ "$operation" == provision ]]; then
  previous=$(az deployment group list "${scope[@]}" --query "[?name=='$foundation_name'].properties" --output json)
  previous_state=$(jq -er 'if length == 0 then "NotStarted" else .[0].provisioningState | strings end' <<<"$previous")
  case "$previous_state" in
    Accepted | Running | Creating | Updating)
      jq -e --arg location "$AZURE_LOCATION" --arg owner "$AURORA_OWNER" \
        '.[0].parameters | .location.value == $location and .owner.value == $owner' <<<"$previous" >/dev/null \
        || die "An active foundation deployment does not match the approved parameters."
      printf 'Watching the existing ARM deployment; no new deployment submitted.\n'
      ;;
    NotStarted | Succeeded | Failed | Canceled)
      check_plan "${foundation[@]}"
      printf 'Submitting the incremental foundation deployment (previous state: %s).\n' "$previous_state"
      az deployment group create "${foundation[@]}" --name "$foundation_name" --mode Incremental --no-wait --output none
      ;;
    *) die "Unexpected previous ARM foundation state: $previous_state." ;;
  esac
  wait_for_foundation
  printf 'ARM reports the static foundation succeeded. Verify the registry and identity grants before deploying the app.\n'
  exit 0
fi

[[ "${AURORA_PUBLIC_STATIC_INGRESS:-}" == approved ]] || die "Public HTTPS ingress for synthetic demo content requires explicit approval."
[[ "${GITHUB_SHA:-}" =~ ^[[:xdigit:]]{40}$ && "$(git rev-parse HEAD)" == "$GITHUB_SHA" ]] \
  || die "The checked-out source does not match the requested release commit."
foundation_status=$(az deployment group show "${scope[@]}" --name "$foundation_name" --query properties --output json)
outputs=$(jq -e 'select(.provisioningState == "Succeeded") | .outputs | objects' <<<"$foundation_status") \
  || die "The static foundation must succeed and publish deployment outputs before app deployment."
registry=$(jq -er '.registryName.value | select(test("^acraurora[a-z0-9]+$"))' <<<"$outputs")
registry_id=$(jq -er '.registryId.value | select(length > 0)' <<<"$outputs")
registry_host=$(jq -er '.registryLoginServer.value | select(test("^[a-z0-9-]+\\.azurecr\\.io$"))' <<<"$outputs")
environment=$(jq -er '.containerEnvironmentId.value | select(length > 0)' <<<"$outputs")
identity=$(jq -er '.pullIdentityId.value | select(length > 0)' <<<"$outputs")
principal=$(jq -er '.pullPrincipalId.value | select(length > 0)' <<<"$outputs")
pull_grants=$(az role assignment list --subscription "$AZURE_SUBSCRIPTION_ID" --scope "$registry_id" \
  --fill-principal-name false --fill-role-definition-name false --output json)
jq -e --arg scope "$registry_id" --arg principal "$principal" \
  'any(.[]; .principalId == $principal and (.scope | ascii_downcase) == ($scope | ascii_downcase)
    and (.roleDefinitionId | endswith("/7f951dda-4ed3-4680-a7ca-43fe172d538d")))' <<<"$pull_grants" >/dev/null \
  || die "An administrator must grant the dedicated Container Apps pull identity AcrPull on this registry."
image="$registry_host/aurora-demo:$GITHUB_SHA"

docker build --build-arg VITE_API_BASE_URL=/api --tag "$image" frontend
container=$(docker run --detach --publish 127.0.0.1::8080 "$image")
trap 'docker rm --force "$container" >/dev/null' EXIT
local_host=$(docker port "$container" 8080/tcp)
[[ "$local_host" =~ ^127\.0\.0\.1:[0-9]+$ ]] || die "The release smoke container did not bind to loopback."
smoke_static_url "http://$local_host"
docker rm --force "$container" >/dev/null
trap - EXIT

az acr login --subscription "$AZURE_SUBSCRIPTION_ID" --name "$registry" --only-show-errors
docker push "$image"
digest=$(az acr repository show --subscription "$AZURE_SUBSCRIPTION_ID" --name "$registry" \
  --image "aurora-demo:$GITHUB_SHA" --query digest --output tsv)
[[ "$digest" =~ ^sha256:[a-f0-9]{64}$ ]] || die "ACR did not return a valid image digest."

frontend=("${scope[@]}" --template-file infra/modules/static-frontend.bicep --parameters
  "location=$AZURE_LOCATION" "owner=$AURORA_OWNER" "environmentId=$environment" "pullIdentityId=$identity"
  "registryLoginServer=$registry_host" "digest=$digest" "commit=$GITHUB_SHA")
check_plan "${frontend[@]}"
fqdn=$(az deployment group create "${frontend[@]}" --name aurora-static-frontend --mode Incremental \
  --query properties.outputs.fqdn.value --output tsv)
[[ "$fqdn" =~ ^[a-z0-9.-]+\.azurecontainerapps\.io$ ]] || die "The deployment did not return an expected HTTPS host."
url="https://$fqdn"
smoke_static_url "$url"
jq -n --arg url "$url" --arg commit "$GITHUB_SHA" --arg digest "$digest" --arg environment "$AZURE_ENV_NAME" \
  --arg checked "$(date -u '+%Y-%m-%dT%H:%M:%SZ')" \
  '{schema_version:1,profile:"static-demo",environment:$environment,commit:$commit,image_digest:$digest,url:$url,checked_at:$checked,verified:"static-host-smoke"}' \
  > aurora-static-deployment.json
