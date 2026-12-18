targetScope = 'subscription'

@minLength(3)
@maxLength(24)
@description('Short demo environment name. Use letters, numbers and hyphens; choose a name not used by other work.')
param environmentName string = 'pci-demo'

@minLength(1)
@maxLength(90)
@description('Dedicated resource group to create. Do not select a group shared with production or other demos.')
param resourceGroupName string = 'rg-${environmentName}'

@description('Resource and model region. GPT-4.1-mini DataZoneStandard quota must be available; US Data Zone is not Central-US-only processing.')
param location string = 'centralus'

@minLength(36)
@maxLength(36)
@description('Your user Object ID in the selected subscription tenant, not an application/client ID. Receives project-scoped Foundry User. No password or API key is needed.')
param operatorObjectId string

@minValue(1)
@description('Monthly warning budget in the subscription billing currency. Alerts are not a spending cap; the default warning period is three months.')
param monthlyBudgetAmount int = 50

@description('Optional cleanup-date reminder (YYYY-MM-DD) stored as a tag. Resources are NEVER automatically deleted.')
param cleanupAfter string = ''

@description('Create agents automatically using a deployment script and a dedicated storage account with Shared Key enabled. Storage and identity remain until manual cleanup. Set false when storage policy blocks keys, then run npm run foundry:deploy locally with Entra authentication.')
param deployAgents bool = true

@description('Changes on each deployment to rerun agent setup. Matching active definitions are reused, not duplicated. No inference is performed.')
param agentBootstrapRunId string = utcNow()

module infrastructure '../infra/main.bicep' = {
  name: 'pci-evidence-infrastructure'
  params: {
    environmentName: environmentName
    resourceGroupName: resourceGroupName
    location: location
    aiDeploymentsLocation: location
    aiFoundryProjectName: 'pci-evidence-demo'
    principalId: operatorObjectId
    principalType: 'User'
    enableHostedAgents: false
    enableCapabilityHost: false
    enableMonitoring: true
    skipAcr: true
    monthlyBudgetAmount: monthlyBudgetAmount
    cleanupAfter: cleanupAfter
  }
}

module agentSetup './agents.bicep' = if (deployAgents) {
  scope: resourceGroup(resourceGroupName)
  name: 'pci-agent-bootstrap'
  params: {
    location: location
    accountName: infrastructure.outputs.AZURE_AI_ACCOUNT_NAME
    projectName: infrastructure.outputs.AZURE_AI_PROJECT_NAME
    projectEndpoint: infrastructure.outputs.AZURE_AI_PROJECT_ENDPOINT
    runId: agentBootstrapRunId
  }
}

output AZURE_RESOURCE_GROUP string = resourceGroupName
output AZURE_SUBSCRIPTION_ID string = subscription().subscriptionId
output AZURE_TENANT_ID string = tenant().tenantId
output AZURE_AI_ACCOUNT_NAME string = infrastructure.outputs.AZURE_AI_ACCOUNT_NAME
output AZURE_AI_PROJECT_NAME string = infrastructure.outputs.AZURE_AI_PROJECT_NAME
output AZURE_AI_PROJECT_ENDPOINT string = infrastructure.outputs.AZURE_AI_PROJECT_ENDPOINT
output AGENT_SETUP_STATUS string = deployAgents ? 'automatic-complete' : 'manual-required'
output FOUNDRY_AGENTS array = deployAgents ? agentSetup!.outputs.agents : []
