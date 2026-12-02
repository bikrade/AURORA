targetScope = 'resourceGroup'

@allowed(['swedencentral'])
param location string = 'swedencentral'
@minLength(40)
@maxLength(40)
param commit string
@minLength(1)
@maxLength(40)
param revisionSuffix string
@minLength(80)
param frontendImage string
@minLength(80)
param backendImage string
@minLength(36)
@maxLength(36)
param apiApplicationId string
@minLength(36)
@maxLength(36)
param spaApplicationId string
@minLength(2)
param publishedRolesJson string

var suffix = uniqueString(resourceGroup().id)
var tags = {
  Project: 'AURORA'
  Mode: 'Connected'
  Owner: 'bikrade'
  ManagedBy: 'GitHubActions'
  Commit: commit
}

resource environment 'Microsoft.App/managedEnvironments@2024-03-01' existing = {
  name: 'cae-aurora-connected'
}
resource registry 'Microsoft.ContainerRegistry/registries@2025-11-01' existing = {
  name: 'acrauroraconnected${suffix}'
}
resource sql 'Microsoft.Sql/servers@2023-08-01' existing = {
  name: 'sql-aurora-connected-${suffix}'
}
resource bus 'Microsoft.ServiceBus/namespaces@2024-01-01' existing = {
  name: 'sb-aurora-connected-${suffix}'
}
resource scheduler 'Microsoft.DurableTask/schedulers@2026-02-01' existing = {
  name: 'dts-aurora-connected-${suffix}'
}
resource insights 'Microsoft.Insights/components@2020-02-02' existing = {
  name: 'appi-aurora-connected'
}
resource pullIdentity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' existing = {
  name: 'id-aurora-connected-pull'
}
resource apiIdentity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' existing = {
  name: 'id-aurora-connected-api'
}
resource workerIdentity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' existing = {
  name: 'id-aurora-connected-worker'
}

var apiHost = 'ca-aurora-connected-api.internal.${environment.properties.defaultDomain}'
var webHost = 'ca-aurora-connected-web.${environment.properties.defaultDomain}'
var common = [
  { name: 'AURORA_ENVIRONMENT', value: 'azure' }
  { name: 'AURORA_DATA_SOURCE', value: 'synthetic' }
  {
    name: 'AURORA_DATABASE_URL'
    value: 'mssql+pyodbc://${sql.properties.fullyQualifiedDomainName}/aurora-connected?driver=ODBC+Driver+18+for+SQL+Server&Encrypt=yes&TrustServerCertificate=no'
  }
  { name: 'AURORA_ENTRA_TENANT_ID', value: subscription().tenantId }
  { name: 'AURORA_ENTRA_API_AUDIENCE', value: apiApplicationId }
  { name: 'AURORA_ALLOWED_HOSTS', value: string([apiHost]) }
  { name: 'AURORA_ALLOWED_ORIGINS', value: string(['https://${webHost}']) }
  {
    name: 'AURORA_FOUNDRY_PROJECT_ENDPOINT'
    value: 'https://bd-ai-foundry-resource.services.ai.azure.com/api/projects/aurora-connected'
  }
  { name: 'AURORA_FOUNDRY_MODEL', value: 'aurora-connected-reasoning' }
  { name: 'AURORA_CONNECTED_SERVICE_BUS_NAMESPACE', value: '${bus.name}.servicebus.windows.net' }
  { name: 'AURORA_CONNECTED_SCHEDULER_ENDPOINT', value: scheduler.properties.endpoint }
  { name: 'AURORA_CONNECTED_ROLE_ENDPOINTS', value: publishedRolesJson }
  { name: 'AURORA_CONNECTED_RELEASE_COMMIT', value: commit }
  { name: 'APPLICATIONINSIGHTS_CONNECTION_STRING', value: insights.properties.ConnectionString }
  { name: 'OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT', value: 'false' }
  { name: 'AZURE_TRACING_GEN_AI_CONTENT_RECORDING_ENABLED', value: 'false' }
]

module api 'br/public:avm/res/app/container-app:0.23.1' = {
  params: {
    name: 'ca-aurora-connected-api'
    location: location
    environmentResourceId: environment.id
    revisionSuffix: revisionSuffix
    activeRevisionsMode: 'Single'
    ingressExternal: false
    ingressAllowInsecure: false
    ingressTargetPort: 8000
    managedIdentities: {
      userAssignedResourceIds: [pullIdentity.id, apiIdentity.id]
    }
    registries: [{ server: registry.properties.loginServer, identity: pullIdentity.id }]
    containers: [
      {
        name: 'api'
        image: backendImage
        command: ['python', '-m', 'aurora.connected.entrypoint', 'api']
        resources: { cpu: json('0.5'), memory: '1Gi' }
        env: concat(common, [
          { name: 'AURORA_MANAGED_IDENTITY_CLIENT_ID', value: apiIdentity.properties.clientId }
        ])
      }
    ]
    scaleSettings: { minReplicas: 0, maxReplicas: 1 }
    enableTelemetry: false
    tags: tags
  }
}

module web 'br/public:avm/res/app/container-app:0.23.1' = {
  params: {
    name: 'ca-aurora-connected-web'
    location: location
    environmentResourceId: environment.id
    revisionSuffix: revisionSuffix
    activeRevisionsMode: 'Single'
    ingressExternal: true
    ingressAllowInsecure: false
    ingressTargetPort: 8080
    managedIdentities: {
      userAssignedResourceIds: [pullIdentity.id]
    }
    registries: [{ server: registry.properties.loginServer, identity: pullIdentity.id }]
    containers: [
      {
        name: 'web'
        image: frontendImage
        resources: { cpu: json('0.25'), memory: '0.5Gi' }
        env: [
          { name: 'CONNECTED_TENANT_ID', value: subscription().tenantId }
          { name: 'CONNECTED_CLIENT_ID', value: spaApplicationId }
          { name: 'CONNECTED_SCOPE', value: 'api://${apiApplicationId}/access_as_user' }
          { name: 'CONNECTED_API_HOST', value: apiHost }
          { name: 'CONNECTED_API_ALLOWED_HOSTS', value: apiHost }
        ]
      }
    ]
    scaleSettings: { minReplicas: 0, maxReplicas: 1 }
    enableTelemetry: false
    tags: tags
  }
}

module worker 'br/public:avm/res/app/container-app:0.23.1' = {
  params: {
    name: 'ca-aurora-connected-worker'
    location: location
    environmentResourceId: environment.id
    revisionSuffix: revisionSuffix
    activeRevisionsMode: 'Single'
    managedIdentities: {
      userAssignedResourceIds: [pullIdentity.id, workerIdentity.id]
    }
    registries: [{ server: registry.properties.loginServer, identity: pullIdentity.id }]
    containers: [
      {
        name: 'worker'
        image: backendImage
        command: ['python', '-m', 'aurora.connected.entrypoint', 'worker']
        resources: { cpu: json('0.5'), memory: '1Gi' }
        env: concat(common, [
          { name: 'AURORA_MANAGED_IDENTITY_CLIENT_ID', value: workerIdentity.properties.clientId }
        ])
      }
    ]
    scaleSettings: { minReplicas: 1, maxReplicas: 1 }
    enableTelemetry: false
    tags: tags
  }
}

output url string = 'https://${web.outputs.fqdn}'
output apiId string = api.outputs.resourceId
output frontendId string = web.outputs.resourceId
output workerId string = worker.outputs.resourceId
