import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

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
