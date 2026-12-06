targetScope = 'resourceGroup'

@allowed(['swedencentral'])
param location string = 'swedencentral'
param owner string = 'bikrade'

var suffix = uniqueString(resourceGroup().id)
var tags = {
  Project: 'AURORA'
  Mode: 'Connected'
  Owner: owner
  ManagedBy: 'GitHubActions'
}

resource migrationIdentity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' existing = {
  name: 'id-aurora-connected-migration'
}

module network 'br/public:avm/res/network/virtual-network:0.10.2' = {
  params: {
    name: 'vnet-aurora-connected'
    location: location
    addressPrefixes: ['10.91.0.0/16']
    subnets: [
      {
        name: 'container-apps'
        addressPrefix: '10.91.0.0/23'
        delegation: 'Microsoft.App/environments'
      }
      {
        name: 'private-endpoints'
        addressPrefix: '10.91.2.0/24'
        privateEndpointNetworkPolicies: 'Disabled'
      }
    ]
    enableTelemetry: false
    tags: tags
  }
}

module sqlDns 'br/public:avm/res/network/private-dns-zone:0.8.1' = {
  params: {
    name: 'privatelink${az.environment().suffixes.sqlServerHostname}'
    virtualNetworkLinks: [
      {
        virtualNetworkResourceId: network.outputs.resourceId
        registrationEnabled: false
      }
    ]
    enableTelemetry: false
    tags: tags
  }
}

module registry 'br/public:avm/res/container-registry/registry:0.13.3' = {
  params: {
    name: 'acrauroraconnected${suffix}'
    location: location
    acrSku: 'Basic'
    acrAdminUserEnabled: false
    anonymousPullEnabled: false
    // Container Apps needs ARM-audience tokens for managed-identity image pulls.
    azureADAuthenticationAsArmPolicyStatus: 'enabled'
    // Explicit public access makes this AVM send network rules that Basic does not support.
    enableTelemetry: false
    tags: tags
  }
}

module environment 'br/public:avm/res/app/managed-environment:0.17.1' = {
  params: {
    name: 'cae-aurora-connected'
    location: location
    infrastructureSubnetResourceId: network.outputs.subnetResourceIds[0]
    internal: false
    appLogsConfiguration: {
      destination: 'azure-monitor'
    }
    workloadProfiles: [
      {
        name: 'Consumption'
        workloadProfileType: 'Consumption'
      }
    ]
    enableTelemetry: false
    tags: tags
  }
}

module sql 'br/public:avm/res/sql/server:0.23.2' = {
  params: {
    name: 'sql-aurora-connected-${suffix}'
    location: location
    administrators: {
      azureADOnlyAuthentication: true
      login: migrationIdentity.name
      principalType: 'Application'
      sid: migrationIdentity.properties.principalId
      tenantId: subscription().tenantId
    }
    publicNetworkAccess: 'Disabled'
    databases: [
      {
        name: 'aurora-connected'
        availabilityZone: -1
        sku: {
          name: 'S0'
          tier: 'Standard'
          capacity: 10
        }
        maxSizeBytes: 250 * 1024 * 1024 * 1024
        requestedBackupStorageRedundancy: 'Local'
        zoneRedundant: false
      }
    ]
    privateEndpoints: [
      {
        name: 'pe-aurora-connected-sql'
        subnetResourceId: network.outputs.subnetResourceIds[1]
        privateDnsZoneGroup: {
          privateDnsZoneGroupConfigs: [
            {
              privateDnsZoneResourceId: sqlDns.outputs.resourceId
            }
          ]
        }
      }
    ]
    enableTelemetry: false
    tags: tags
  }
}

module bus 'br/public:avm/res/service-bus/namespace:0.17.2' = {
  params: {
    name: 'sb-aurora-connected-${suffix}'
    location: location
    skuObject: {
      name: 'Standard'
    }
    disableLocalAuth: true
    minimumTlsVersion: '1.2'
    topics: [
      for name in ['business-events', 'workflow-events', 'enterprise-actions']: {
        name: name
        requiresDuplicateDetection: true
        duplicateDetectionHistoryTimeWindow: 'P1D'
        defaultMessageTimeToLive: 'P7D'
        subscriptions: [
          {
            name: 'aurora-connected-worker'
            maxDeliveryCount: 5
            lockDuration: 'PT2M'
            deadLetteringOnMessageExpiration: true
          }
        ]
      }
    ]
    enableTelemetry: false
    tags: tags
  }
}

resource scheduler 'Microsoft.DurableTask/schedulers@2026-02-01' = {
  name: 'dts-aurora-connected-${suffix}'
  location: location
  tags: tags
  properties: {
    sku: {
      name: 'Consumption'
    }
    publicNetworkAccess: 'Enabled'
    ipAllowlist: ['0.0.0.0/0']
  }
}

resource taskhub 'Microsoft.DurableTask/schedulers/taskHubs@2026-02-01' = {
  parent: scheduler
  name: 'aurora-connected'
}

module logs 'br/public:avm/res/operational-insights/workspace:0.16.2' = {
  params: {
    name: 'log-aurora-connected'
    location: location
    skuName: 'PerGB2018'
    dataRetention: 30
    dailyQuotaGb: '0.2'
    enableTelemetry: false
    tags: tags
  }
}

module insights 'br/public:avm/res/insights/component:0.8.0' = {
  params: {
    name: 'appi-aurora-connected'
    location: location
    workspaceResourceId: logs.outputs.resourceId
    disableLocalAuth: true
    enableTelemetry: false
    tags: tags
  }
}

output registryName string = registry.outputs.name
output registryId string = registry.outputs.resourceId
output registryLoginServer string = registry.outputs.loginServer
output environmentId string = environment.outputs.resourceId
output environmentDomain string = environment.outputs.defaultDomain
output sqlServerName string = sql.outputs.name
output sqlServerId string = sql.outputs.resourceId
output sqlHostname string = sql.outputs.fullyQualifiedDomainName
output sqlDatabaseName string = 'aurora-connected'
output serviceBusId string = bus.outputs.resourceId
output serviceBusNamespace string = '${bus.outputs.name}.servicebus.windows.net'
output schedulerId string = scheduler.id
output schedulerEndpoint string = scheduler.properties.endpoint
output taskhubId string = taskhub.id
output applicationInsightsId string = insights.outputs.resourceId
output logAnalyticsId string = logs.outputs.resourceId
output virtualNetworkId string = network.outputs.resourceId
