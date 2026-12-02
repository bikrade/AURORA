targetScope = 'resourceGroup'

@allowed(['swedencentral'])
param location string = 'swedencentral'
@minLength(80)
param backendImage string
@minLength(36)
@maxLength(36)
param apiApplicationId string
param seedEmpty bool = false

var suffix = uniqueString(resourceGroup().id)
var tags = {
  Project: 'AURORA'
  Mode: 'Connected'
  Owner: 'bikrade'
  ManagedBy: 'GitHubActions'
}

resource appsEnvironment 'Microsoft.App/managedEnvironments@2024-03-01' existing = {
  name: 'cae-aurora-connected'
}
resource registry 'Microsoft.ContainerRegistry/registries@2025-11-01' existing = {
  name: 'acrauroraconnected${suffix}'
}
resource sql 'Microsoft.Sql/servers@2023-08-01' existing = {
  name: 'sql-aurora-connected-${suffix}'
}
resource pullIdentity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' existing = {
  name: 'id-aurora-connected-pull'
}
resource migrationIdentity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' existing = {
  name: 'id-aurora-connected-migration'
}
resource apiIdentity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' existing = {
  name: 'id-aurora-connected-api'
}
resource workerIdentity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' existing = {
  name: 'id-aurora-connected-worker'
}
resource releaseIdentity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' existing = {
  name: 'id-aurora-connected-release'
}

var jobEnv = [
  { name: 'AURORA_ENVIRONMENT', value: 'azure' }
  { name: 'AURORA_DATA_SOURCE', value: 'synthetic' }
  {
    name: 'AURORA_DATABASE_URL'
    value: 'mssql+pyodbc://${sql.properties.fullyQualifiedDomainName}/aurora-connected?driver=ODBC+Driver+18+for+SQL+Server&Encrypt=yes&TrustServerCertificate=no'
  }
  { name: 'AURORA_ENTRA_TENANT_ID', value: subscription().tenantId }
  { name: 'AURORA_ENTRA_API_AUDIENCE', value: apiApplicationId }
  {
    name: 'AURORA_ALLOWED_HOSTS'
    value: string(['ca-aurora-connected-api.internal.${appsEnvironment.properties.defaultDomain}'])
  }
  {
    name: 'AURORA_ALLOWED_ORIGINS'
    value: string(['https://ca-aurora-connected-web.${appsEnvironment.properties.defaultDomain}'])
  }
  { name: 'AURORA_CONNECTED_CONTROLLED_JOB', value: 'github-reviewed' }
]

var manualConfig = {
  triggerType: 'Manual'
  replicaRetryLimit: 0
  manualTriggerConfig: { parallelism: 1, replicaCompletionCount: 1 }
  registries: [{ server: registry.properties.loginServer, identity: pullIdentity.id }]
}

// The pinned jobs module requires strings but does not convert them to numeric CPU values.
resource migrate 'Microsoft.App/jobs@2026-01-01' = {
  name: 'job-aurora-connected-migrate'
  location: location
  tags: tags
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: {
      '${pullIdentity.id}': {}
      '${migrationIdentity.id}': {}
    }
  }
  properties: {
    environmentId: appsEnvironment.id
    configuration: union(manualConfig, { replicaTimeout: 900 })
    template: {
      containers: [
        {
          name: 'migrate'
          image: backendImage
          command: ['python', '-m', 'aurora.connected.initialize']
          args: seedEmpty ? ['--seed-empty'] : []
          resources: { cpu: json('0.5'), memory: '1Gi' }
          env: concat(jobEnv, [
            {
              name: 'AURORA_MANAGED_IDENTITY_CLIENT_ID'
              value: migrationIdentity.properties.clientId
            }
            {
              name: 'AURORA_CONNECTED_SQL_API_OBJECT_ID'
              value: apiIdentity.properties.principalId
            }
            {
              name: 'AURORA_CONNECTED_SQL_WORKER_OBJECT_ID'
              value: workerIdentity.properties.principalId
            }
            {
              name: 'AURORA_CONNECTED_SQL_RELEASE_OBJECT_ID'
              value: releaseIdentity.properties.principalId
            }
          ])
        }
      ]
    }
  }
}

resource acceptance 'Microsoft.App/jobs@2026-01-01' = {
  name: 'job-aurora-connected-verify'
  location: location
  tags: tags
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: {
      '${pullIdentity.id}': {}
      '${releaseIdentity.id}': {}
    }
  }
  properties: {
    environmentId: appsEnvironment.id
    configuration: union(manualConfig, { replicaTimeout: 180 })
    template: {
      containers: [
        {
          name: 'verify'
          image: backendImage
          command: ['python', '-m', 'aurora.connected.acceptance']
          resources: { cpu: json('0.25'), memory: '0.5Gi' }
          env: concat(jobEnv, [
            {
              name: 'AURORA_MANAGED_IDENTITY_CLIENT_ID'
              value: releaseIdentity.properties.clientId
            }
          ])
        }
      ]
    }
  }
}

output migrationJobId string = migrate.id
output acceptanceJobId string = acceptance.id
