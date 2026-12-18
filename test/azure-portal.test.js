import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { apiVersion, foundryAgents, agentDefinition } from '../src/foundry.js';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const template = JSON.parse(read('../azure/portal/azuredeploy.json'));

test('README deployment button targets the self-contained subscription template', () => {
  const badge = read('../README.md').match(/\[!\[Deploy to Azure\]\([^)]+\)\]\(([^)]+)\)/);
  assert.ok(badge, 'README must expose a deployment button');
  const prefix = 'https://portal.azure.com/#create/Microsoft.Template/uri/';
  assert.ok(badge[1].startsWith(prefix));
  const raw = new URL(decodeURIComponent(badge[1].slice(prefix.length)));
  assert.equal(raw.origin, 'https://raw.githubusercontent.com');
  assert.ok(raw.pathname.endsWith('/azure/portal/azuredeploy.json'), 'button must select the generated JSON, not Bicep');
  assert.ok(template.$schema.endsWith('/subscriptionDeploymentTemplate.json#'));
  const checkEmbeddedModules = current => {
    for (const resource of Object.values(current.resources || {})) {
      if (resource.type !== 'Microsoft.Resources/deployments') continue;
      assert.equal(resource.properties.templateLink, undefined, 'portal deployment must not need separately hosted modules');
      assert.ok(resource.properties.template);
      checkEmbeddedModules(resource.properties.template);
    }
  };
  checkEmbeddedModules(template);
});

test('portal bootstrap uses the same four no-tool definitions as the local Foundry client', () => {
  const manifest = JSON.parse(read('../azure/portal/agent-definitions.json'));
  assert.equal(manifest.apiVersion, apiVersion);
  assert.deepEqual(manifest.agents.map(agent => agent.name), foundryAgents.map(agent => agent.name));
  for (const [index, agent] of manifest.agents.entries()) {
    assert.deepEqual(agent.definition, agentDefinition(foundryAgents[index]));
  }
  const module = template.resources.find(resource => resource.name === 'pci-agent-bootstrap');
  assert.ok(module.dependsOn.some(dependency => dependency.includes('pci-evidence-infrastructure')));
  const setup = module.properties.template;
  assert.deepEqual(JSON.parse(setup.variables.manifest), manifest);
  const script = setup.resources.find(resource => resource.type === 'Microsoft.Resources/deploymentScripts');
  const role = setup.resources.find(resource => resource.type === 'Microsoft.Authorization/roleAssignments');
  assert.ok(role.scope.includes('/projects/'), 'bootstrap access must be project-scoped');
  assert.ok(script.dependsOn.some(dependency => dependency.includes('roleAssignments')));
  assert.equal(script.identity.type, 'UserAssigned');
  assert.equal(script.properties.cleanupPreference, 'Always');
  assert.equal(script.properties.primaryScriptUri, undefined, 'bootstrap must be embedded, not downloaded as remote executable code');
  assert.equal(setup.variables.bootstrap, read('../azure/portal/bootstrap-agents.py'));
  assert.ok(script.properties.scriptContent.includes("variables('bootstrap')"));
  assert.equal(template.outputs.FOUNDRY_AGENTS.type, 'array');
});

test('portal bootstrap mounts its own key-enabled storage without exposing keys in outputs', () => {
  const setup = template.resources.find(resource => resource.name === 'pci-agent-bootstrap').properties.template;
  const storage = setup.resources.find(resource => resource.type === 'Microsoft.Storage/storageAccounts');
  const script = setup.resources.find(resource => resource.type === 'Microsoft.Resources/deploymentScripts');
  assert.equal(storage.properties.allowSharedKeyAccess, true);
  assert.equal(storage.properties.supportsHttpsTrafficOnly, true);
  assert.equal(storage.properties.allowBlobPublicAccess, false);
  assert.equal(storage.properties.minimumTlsVersion, 'TLS1_2');
  assert.equal(script.properties.storageAccountSettings.storageAccountName, storage.name);
  assert.match(script.properties.storageAccountSettings.storageAccountKey,
    /^\[listKeys\(resourceId\('Microsoft\.Storage\/storageAccounts', .+\)\.keys\[0\]\.value\]$/);
  assert.ok(script.dependsOn.some(dependency => dependency.includes('Microsoft.Storage/storageAccounts')));
  assert.ok(!JSON.stringify(setup.outputs).includes('listKeys('), 'storage keys must not be deployment outputs');
});

test('portal bootstrap can be skipped without reading outputs from an undeployed module', () => {
  const module = template.resources.find(resource => resource.name === 'pci-agent-bootstrap');
  assert.equal(module.condition, "[parameters('deployAgents')]");
  assert.match(template.outputs.FOUNDRY_AGENTS.value, /^\[if\(parameters\('deployAgents'\), .+, createArray\(\)\)\]$/);
  assert.equal(template.outputs.AGENT_SETUP_STATUS.value, "[if(parameters('deployAgents'), 'automatic-complete', 'manual-required')]");
  const scripts = current => Object.values(current.resources || {}).flatMap(resource =>
    resource.type === 'Microsoft.Resources/deploymentScripts' ? [resource] :
      resource.type === 'Microsoft.Resources/deployments' ? scripts(resource.properties.template) : []);
  assert.equal(scripts(template).length, scripts(module.properties.template).length,
    'every deployment script must be inside the optional module, including its identity and role');
});

test('portal entry point keeps hosting disabled and requires the reader to select their identity', () => {
  assert.ok(!Object.hasOwn(template.parameters.operatorObjectId, 'defaultValue'));
  const infrastructure = template.resources.find(resource => resource.name === 'pci-evidence-infrastructure');
  const params = infrastructure.properties.parameters;
  assert.equal(params.principalId.value, "[parameters('operatorObjectId')]");
  assert.equal(params.principalType.value, 'User');
  assert.equal(params.enableHostedAgents.value, false);
  assert.equal(params.enableCapabilityHost.value, false);
  assert.equal(params.skipAcr.value, true);
  assert.equal(params.monthlyBudgetAmount.value, "[parameters('monthlyBudgetAmount')]");
  assert.equal(params.cleanupAfter.value, "[parameters('cleanupAfter')]");
  for (const name of ['AZURE_AI_PROJECT_ENDPOINT', 'AZURE_SUBSCRIPTION_ID', 'AZURE_TENANT_ID']) {
    assert.equal(template.outputs[name].type, 'string', `${name} must be available for the existing Node client`);
  }
});
