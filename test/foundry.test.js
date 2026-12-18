import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { agentDefinition, foundryAgents, loadFoundryConfig, reviewContext, validateAgentOutput, runFoundryReview } from '../src/foundry.js';
import { applyAction, initialState } from '../src/workflow.js';
import { createApp } from '../server.js';

const action = (state, name, extra = {}) => applyAction(state, { action: name, role: 'operator', ...extra });
const prepared = () => action(action(initialState(), 'collect'), 'test');

test('Foundry configuration follows the selected azd environment without mixing destinations', t => {
  const azureDirectory = mkdtempSync(join(tmpdir(), 'pci-config-test-'));
  t.after(() => rmSync(azureDirectory, { recursive: true }));
  const subscription = '00000000-0000-0000-0000-000000000001';
  const tenant = '00000000-0000-0000-0000-000000000002';
  for (const name of ['reader-demo', 'second-demo']) {
    const directory = join(azureDirectory, '.azure', name);
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, '.env'), [
      `AZURE_AI_PROJECT_ENDPOINT="https://${name}.services.ai.azure.com/api/projects/sample"`,
      `AZURE_SUBSCRIPTION_ID="${subscription}"`, `AZURE_TENANT_ID="${tenant}"`
    ].join('\n'));
  }
  writeFileSync(join(azureDirectory, '.azure', 'config.json'), JSON.stringify({ defaultEnvironment: 'reader-demo' }));
  const load = env => loadFoundryConfig({ azureDirectory, env });
  assert.equal(load({}).endpoint, 'https://reader-demo.services.ai.azure.com/api/projects/sample');
  assert.equal(load({ AZURE_ENV_NAME: 'second-demo' }).endpoint, 'https://second-demo.services.ai.azure.com/api/projects/sample');
  assert.throws(() => load({ AZURE_ENV_NAME: 'missing-demo' }), /no .env file/);
  assert.throws(() => load({ AZURE_ENV_NAME: '..\\other' }), /Invalid AZURE_ENV_NAME/);
  assert.throws(() => load({ AZURE_SUBSCRIPTION_ID: subscription }), /all three/);
  const explicit = {
    AZURE_AI_PROJECT_ENDPOINT: 'https://explicit-demo.services.ai.azure.com/api/projects/sample/',
    AZURE_SUBSCRIPTION_ID: subscription, AZURE_TENANT_ID: tenant
  };
  writeFileSync(join(azureDirectory, '.azure', 'config.json'), '{broken');
  assert.equal(load(explicit).endpoint, 'https://explicit-demo.services.ai.azure.com/api/projects/sample');
  assert.throws(() => load({}), SyntaxError, 'corrupt configuration must not silently select a different project');
  for (const endpoint of ['http://example.test', 'https://example.test/api/projects/sample', 'https://explicit-demo.services.ai.azure.com/api/projects/sample?key=x']) {
    assert.throws(() => load({ ...explicit, AZURE_AI_PROJECT_ENDPOINT: endpoint }), /canonical HTTPS/);
  }
});

test('a cloud command in a fresh checkout explains the missing configuration', t => {
  const azureDirectory = mkdtempSync(join(tmpdir(), 'pci-empty-config-'));
  t.after(() => rmSync(azureDirectory, { recursive: true }));
  assert.throws(() => loadFoundryConfig({ azureDirectory, env: {} }), /Foundry configuration missing/);
});

function outputFor(name, context) {
  return {
    summary: 'Synthetic evidence review; owner approval and independent QSA judgment remain required.',
    evidenceIds: context.evidence.map(e => e.id),
    findings: name === 'control-tester' ? context.evidence.map(e => ({
      requirement: e.requirement, evidenceId: e.id,
      status: e.requirement === '6.4.3' ? 'exception' : 'pass',
      reason: e.requirement === '6.4.3' ? 'Script is unauthorized.' : 'Synthetic check passes.'
    })) : [],
    riskDraft: name === 'risk-analysis-drafter' ? {
      assets: 'Synthetic checkout pages.', threats: 'Unauthorized scripts.',
      factors: 'Internet exposure and frequent releases.', frequency: 'Proposed daily evaluation.',
      rationale: 'Reduce detection delay.', review: 'Qualified owner validates 12.3.1 annually and after material change.'
    } : null
  };
}
function clientFor(state, transform = value => value) {
  const context = reviewContext(state);
  return {
    calls: [],
    async request(path, body) {
      this.calls.push({ path, body });
      if (path.startsWith('/agents/')) {
        const name = path.split('/')[2];
        return { versions: { latest: { version: '2', status: 'active', definition: agentDefinition(foundryAgents.find(a => a.name === name)) } } };
      }
      const name = body.agent.name;
      return {
        id: `response-${name}`, status: 'completed', model: 'gpt-4.1-mini', usage: { input_tokens: 120, output_tokens: 70 },
        output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(transform(outputFor(name, context), name)) }] }]
      };
    }
  };
}

test('bounded Foundry chain pins current versions, grounds outputs and preserves workflow authority', async () => {
  const state = prepared();
  const before = structuredClone(state);
  const client = clientFor(state);
  const report = await runFoundryReview(state, client);
  assert.equal(client.calls.filter(c => c.path === '/openai/responses').length, 4);
  assert.equal(report.inputTokens, 480);
  assert.equal(report.outputTokens, 280);
  assert.ok(report.agents.every(a => a.version === '2'));
  assert.equal(client.calls.at(-1).body.agent.version, '2');
  assert.deepEqual(state, before);
  assert.equal(state.risk, null);
  assert.equal(state.tickets[0].status, 'open');
  const submitted = action({ ...state, foundryReview: report }, 'use-foundry-draft');
  assert.equal(submitted.risk.status, 'draft');
  assert.equal(submitted.risk.decision, null);
  assert.equal(submitted.risk.provenance.version, '2');
  const approved = action(submitted, 'review-risk', { role: 'owner', decision: 'approve', note: 'Owner independently reviewed the proposed frequency.' });
  assert.throws(() => action(approved, 'use-foundry-draft'), /approved analysis/);
  const stale = action({ ...state, foundryReview: report }, 'collect');
  assert.throws(() => action(stale, 'use-foundry-draft'), /new Foundry review/);
  assert.throws(() => action({ ...state, foundryReview: report }, 'use-foundry-draft', { role: 'qsa' }), /operator demo role/);
});

test('untrusted model fields and fabricated evidence fail closed, without a template fallback', async () => {
  const state = prepared();
  const context = reviewContext(state);
  const output = outputFor('control-tester', context);
  output.findings[0].evidenceId = 'EVD-FABRICATED';
  assert.throws(() => validateAgentOutput('control-tester', output, context), /ungrounded/);
  const draft = outputFor('risk-analysis-drafter', context);
  draft.riskDraft.status = 'approved';
  assert.throws(() => validateAgentOutput('risk-analysis-drafter', draft, context), /invalid risk draft/);
  await assert.rejects(runFoundryReview(state, clientFor(state, output => ({ ...output, grant: 'QSA access' }))), /unexpected output shape/);
  const changedClient = clientFor(state);
  const request = changedClient.request.bind(changedClient);
  changedClient.request = async (path, body) => {
    const result = await request(path, body);
    if (path.startsWith('/agents/')) result.versions.latest.definition.tools = [{ type: 'web_search' }];
    return result;
  };
  await assert.rejects(runFoundryReview(state, changedClient), /differs from the checked-in definition/);
  assert.equal(state.risk, null);
  assert.equal(state.attestations.length, 0);
});

test('outbound context excludes human notes, forbidden attachment and historical model text', () => {
  let state = prepared();
  state = action(state, 'draft');
  state = action(state, 'review-risk', { role: 'owner', decision: 'return', note: 'PRIVATE_OWNER_NOTE not intended as model input.' });
  state.foundryReview = { arbitrary: 'PRIVATE_PREVIOUS_MODEL_NOTE' };
  const context = JSON.stringify(reviewContext(state));
  assert.doesNotMatch(context, /PRIVATE_|cardholderData|SYNTHETIC_BLOCKED_FIELD/);
  assert.throws(() => reviewContext(initialState()), /Collect evidence/);
});

test('HTTP Foundry calls require opt-in, operator role, and reject concurrent state mutation', { timeout: 10000 }, async t => {
  const directory = mkdtempSync(join(tmpdir(), 'pci-foundry-test-'));
  let finish;
  let reviewed;
  const app = createApp({
    stateFile: join(directory, 'state.json'), foundryEnabled: true,
    review: state => new Promise(resolve => { reviewed = state; finish = resolve; })
  });
  await new Promise(resolve => app.listen(0, '127.0.0.1', resolve));
  t.after(async () => { await new Promise(resolve => app.close(resolve)); rmSync(directory, { recursive: true }); });
  const url = `http://127.0.0.1:${app.address().port}`;
  const post = (action, role = 'operator') => fetch(url + '/api/action', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, role })
  });
  assert.equal((await post('foundry-review', 'qsa')).status, 403);
  await post('collect'); await post('test');
  const pending = post('foundry-review');
  while (!finish) await new Promise(resolve => setImmediate(resolve));
  assert.equal((await post('reset')).status, 409);
  const report = await runFoundryReview(reviewed, clientFor(reviewed));
  finish(report);
  assert.equal((await pending).status, 200);
  const result = await fetch(url + '/api/state').then(r => r.json());
  assert.equal(result.foundryReview.agents.length, 4);
  assert.equal(result.tickets[0].status, 'open');
  assert.equal(result.risk, null);
  const offline = createApp({ stateFile: join(directory, 'offline.json'), foundryEnabled: false });
  await new Promise(resolve => offline.listen(0, '127.0.0.1', resolve));
  try {
    const response = await fetch(`http://127.0.0.1:${offline.address().port}/api/action`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"action":"foundry-review","role":"operator"}'
    });
    assert.equal(response.status, 409);
  } finally { await new Promise(resolve => offline.close(resolve)); }
});
