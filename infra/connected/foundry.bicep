targetScope = 'resourceGroup'

@allowed(['swedencentral'])
param location string = 'swedencentral'

resource existingFoundry 'Microsoft.CognitiveServices/accounts@2025-06-01' existing = {
  name: 'bd-ai-foundry-resource'
}

resource project 'Microsoft.CognitiveServices/accounts/projects@2026-09-01' = {
  parent: existingFoundry
  name: 'aurora-connected'
  location: location
  identity: {
    type: 'SystemAssigned'
  }
  tags: {
    Project: 'AURORA'
    Mode: 'Connected'
    ManagedBy: 'GitHubActions'
    Owner: 'bikrade'
  }
  properties: {
    displayName: 'AURORA Connected'
    description: 'Isolated synthetic Retail workloads; no authority over Simulation.'
  }
}

resource model 'Microsoft.CognitiveServices/accounts/deployments@2025-06-01' = {
  parent: existingFoundry
  name: 'aurora-connected-reasoning'
  sku: {
    name: 'Standard'
    capacity: 50
  }
  properties: {
    model: {
      format: 'OpenAI'
      name: 'gpt-4.1-mini'
      version: '2025-04-14'
    }
    versionUpgradeOption: 'NoAutoUpgrade'
  }
}

output projectId string = project.id
output projectPrincipalId string = project.identity.principalId
output modelDeploymentId string = model.id
output modelDeploymentName string = model.name
