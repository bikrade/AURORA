targetScope = 'resourceGroup'

@description('Explicitly approved Azure location.')
param location string

@description('Accountable owner for these dedicated demonstration resources.')
@minLength(1)
param owner string

var suffix = uniqueString(resourceGroup().id)
var tags = {
  Project: 'AURORA'
  Version: '2.0'
  Environment: 'Development'
  Purpose: 'ExecutiveBriefing'
  ManagedBy: 'GitHubActions'
  Owner: owner
}

resource registry 'Microsoft.ContainerRegistry/registries@2025-11-01' = {
  name: 'acraurora${suffix}'
  location: location
  tags: tags
  sku: {
    name: 'Basic'
  }
  properties: {
    adminUserEnabled: false
    anonymousPullEnabled: false
    roleAssignmentMode: 'LegacyRegistryPermissions'
    policies: {
      azureADAuthenticationAsArmPolicy: {
        status: 'enabled'
      }
    }
  }
}

resource pullIdentity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: 'id-aurora-static-pull'
  location: location
  tags: tags
}

resource containerEnvironment 'Microsoft.App/managedEnvironments@2024-03-01' = {
  name: 'cae-aurora-static'
  location: location
  tags: tags
  properties: {
    // Omit the log destination to disable storage; ARM rejects the literal 'none'.
    workloadProfiles: [
      {
        name: 'Consumption'
        workloadProfileType: 'Consumption'
      }
    ]
  }
}

output registryName string = registry.name
output registryId string = registry.id
output registryLoginServer string = registry.properties.loginServer
output pullIdentityId string = pullIdentity.id
output pullPrincipalId string = pullIdentity.properties.principalId
output containerEnvironmentId string = containerEnvironment.id
