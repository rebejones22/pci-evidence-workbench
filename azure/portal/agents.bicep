targetScope = 'resourceGroup'

param location string
param accountName string
param projectName string
param projectEndpoint string
param runId string

var manifest = loadTextContent('./agent-definitions.json')
var bootstrap = loadTextContent('./bootstrap-agents.py')

resource account 'Microsoft.CognitiveServices/accounts@2025-06-01' existing = {
  name: accountName
}
resource project 'Microsoft.CognitiveServices/accounts/projects@2025-06-01' existing = {
  parent: account
  name: projectName
}

resource identity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: 'id-pci-agent-bootstrap'
  location: location
  tags: {
    purpose: 'synthetic-pci-agent-setup'
  }
}

resource agentCreator 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(project.id, identity.id, 'pci-agent-bootstrap')
  scope: project
  properties: {
    principalId: identity.properties.principalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', '53ca6127-db72-4b80-b1b0-d745d6d5456d')
  }
}

resource bootstrapStorage 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: 'stpci${uniqueString(resourceGroup().id, 'agent-bootstrap')}'
  location: location
  tags: {
    purpose: 'synthetic-pci-agent-setup'
  }
  sku: {
    name: 'Standard_LRS'
  }
  kind: 'StorageV2'
  properties: {
    allowSharedKeyAccess: true
    supportsHttpsTrafficOnly: true
    allowBlobPublicAccess: false
    minimumTlsVersion: 'TLS1_2'
  }
}

resource setup 'Microsoft.Resources/deploymentScripts@2023-08-01' = {
  name: 'pci-agent-bootstrap'
  location: location
  tags: {
    purpose: 'synthetic-pci-agent-setup'
  }
  kind: 'AzureCLI'
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: {
      '${identity.id}': {}
    }
  }
  properties: {
    azCliVersion: '2.89.1'
    forceUpdateTag: runId
    timeout: 'PT30M'
    cleanupPreference: 'Always'
    retentionInterval: 'PT1H'
    storageAccountSettings: {
      storageAccountName: bootstrapStorage.name
      storageAccountKey: bootstrapStorage.listKeys().keys[0].value
    }
    environmentVariables: [
      {
        name: 'PROJECT_ENDPOINT'
        value: projectEndpoint
      }
      {
        name: 'AGENT_MANIFEST'
        value: manifest
      }
    ]
    scriptContent: 'set -euo pipefail\npython3 - <<\'PCI_AGENT_BOOTSTRAP\'\n${bootstrap}\nPCI_AGENT_BOOTSTRAP\n'
  }
  dependsOn: [
    agentCreator
  ]
}

output agents array = setup.properties.outputs.agents
