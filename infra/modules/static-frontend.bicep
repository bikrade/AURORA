targetScope = 'resourceGroup'

param location string
param owner string
param environmentId string
param pullIdentityId string
param registryLoginServer string
@description('Verified sha256 image digest, not a mutable tag.')
@minLength(71)
@maxLength(71)
param digest string
@minLength(40)
@maxLength(40)
param commit string

resource frontend 'Microsoft.App/containerApps@2024-03-01' = {
  name: 'ca-aurora-static'
  location: location
  tags: {
    Project: 'AURORA'
    Version: '2.0'
    Environment: 'Development'
    Purpose: 'ExecutiveBriefing'
    ManagedBy: 'GitHubActions'
    Owner: owner
    Commit: commit
  }
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: {
      '${pullIdentityId}': {}
    }
  }
  properties: {
    environmentId: environmentId
    workloadProfileName: 'Consumption'
    configuration: {
      activeRevisionsMode: 'Single'
      ingress: {
        external: true
        allowInsecure: false
        targetPort: 8080
        transport: 'auto'
      }
      registries: [
        {
          server: registryLoginServer
          identity: pullIdentityId
        }
      ]
    }
    template: {
      containers: [
        {
          name: 'frontend'
          image: '${registryLoginServer}/aurora-demo@${digest}'
          resources: {
            cpu: json('0.25')
            memory: '0.5Gi'
          }
          probes: [
            {
              type: 'Readiness'
              httpGet: {
                path: '/healthz'
                port: 8080
              }
              periodSeconds: 5
            }
          ]
        }
      ]
      scale: {
        minReplicas: 0
        maxReplicas: 1
      }
    }
  }
}

output fqdn string = frontend.properties.configuration.ingress.fqdn
