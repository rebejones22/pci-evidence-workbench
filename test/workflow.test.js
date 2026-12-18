import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { initialState, applyAction, publicState, readPackage, readSyntheticSources } from '../src/workflow.js';
import { createApp } from '../server.js';

const action = (state, name, extra = {}) => applyAction(state, { action: name, role: 'operator', ...extra });
const ownerNote = 'Reviewed synthetic scope and evidence; control operation confirmed for this demo.';

test('connected four-agent flow preserves independent human decisions', () => {
  let state = initialState();
  const source = readSyntheticSources('baseline', state.now);
  state = action(state, 'collect');
  assert.equal(state.evidence.length, 3);
  assert.equal(state.evidence[1].data.authorizationTicket.status, 'pending');
  assert.equal(state.quarantine.length, 1);
  assert.equal(JSON.stringify(state.evidence).includes('cardholderData'), false);
  assert.equal(state.evidence[0].hash, createHash('sha256').update(JSON.stringify(source[0])).digest('hex'));
  state = action(state, 'test');
  assert.equal(state.results.filter(r => r.status === 'exception').length, 1);
  assert.equal(state.tickets[0].requirement, '6.4.3');
  assert.equal(state.notifications.length, 1);
  state = action(state, 'test');
  assert.equal(state.tickets.length, 1, 'retests do not duplicate open tickets');
  assert.throws(() => action(state, 'attest', { role: 'owner', requirement: '6.4.3', note: ownerNote }), /passing test/);
  state = action(state, 'draft');
  assert.equal(state.risk.status, 'draft');
  assert.throws(() => action(state, 'review-risk', { decision: 'approve', note: ownerNote }), /owner demo role/);
  state = action(state, 'review-risk', { role: 'owner', decision: 'return', note: 'Validate the frequency against the complete assessment scope.' });
  assert.equal(state.risk.status, 'returned');
  state = action(state, 'draft');
  state = action(state, 'review-risk', { role: 'owner', decision: 'approve', note: ownerNote });
  state = action(state, 'package');
  const earlyPackage = structuredClone(state.packages[0]);
  assert.ok(earlyPackage.gaps.length > 0);
  state = action(state, 'remediate');
  assert.deepEqual(readSyntheticSources('baseline', state.now), source, 'baseline fixture is unchanged');
  assert.equal(state.tickets[0].status, 'open');
  state = action(state, 'collect');
  assert.equal(state.evidence.at(-2).data.authorizationTicket.status, 'approved');
  assert.throws(() => action(state, 'attest', { role: 'owner', requirement: '6.4.3', note: ownerNote }), /passing test/);
  state = action(state, 'test');
  assert.equal(state.tickets[0].status, 'open', 'passing check alone does not close ticket');
  for (const requirement of ['6.4.3', '8.4.2', '11.6.1']) state = action(state, 'attest', { role: 'owner', requirement, note: ownerNote });
  assert.equal(state.tickets[0].status, 'resolved');
  assert.deepEqual(publicState(state).gaps, []);
  state = action(state, 'package');
  assert.deepEqual(state.packages[0], earlyPackage, 'earlier package remains unchanged');
  assert.equal(state.packages.at(-1).gaps.length, 0);
  assert.throws(() => readPackage(state, 'qsa'), /absent or expired/);
  state = action(state, 'grant', { role: 'owner' });
  assert.throws(() => readPackage(state, 'operator'), /qsa demo role/);
  const read = readPackage(state, 'qsa');
  state = read.state;
  assert.equal(read.package.id, state.grant.packageId);
  assert.equal(state.audit.at(-1).action, 'Evidence package downloaded');
  state = action(state, 'qsa-request', { role: 'qsa', note: 'Please explain the script authorization review and its evidence.' });
  state = action(state, 'respond', { role: 'owner', requestId: state.requests[0].id, note: 'See the authorized inventory snapshot and owner attestation in the package.' });
  assert.equal(state.requests[0].status, 'answered');
  assert.equal('compliant' in state, false);
  state = action(state, 'advance');
  state = action(state, 'advance');
  assert.throws(() => readPackage(state, 'qsa'), /expired/);
});

test('stale evidence fails closed and current snapshots require re-attestation', () => {
  let state = action(action(initialState(), 'collect'), 'test');
  state = action(state, 'attest', { role: 'owner', requirement: '8.4.2', note: ownerNote });
  state.now = new Date(Date.parse(state.now) + 86400000).toISOString();
  assert.throws(() => action(state, 'attest', { role: 'owner', requirement: '11.6.1', note: ownerNote }), /fresh evidence/);
  state = action(state, 'test');
  assert.ok(state.results.slice(-3).every(r => r.status === 'exception' && r.reason.includes('stale')));
  const counts = { evidence: state.evidence.length, tests: state.results.length };
  state = action(state, 'advance');
  assert.equal(state.evidence.length, counts.evidence + 3);
  assert.equal(state.results.length, counts.tests + 3);
  assert.ok(publicState(state).gaps.includes('8.4.2: current evidence not attested'));
});

test('invalid actions and decisions cannot mutate original state', () => {
  let state = initialState();
  const original = structuredClone(state);
  assert.throws(() => action(state, 'test'), /Collect evidence/);
  assert.throws(() => action(state, 'collect', { role: 'qsa' }), /operator demo role/);
  assert.throws(() => action(state, 'unknown'), /Unknown action/);
  assert.deepEqual(state, original);
  state = action(action(action(state, 'collect'), 'test'), 'draft');
  assert.throws(() => action(state, 'review-risk', { role: 'owner', decision: 'approve', note: ' ' }), /8–2,000/);
  assert.throws(() => action(state, 'review-risk', { role: 'owner', decision: 'bypass', note: ownerNote }), /approve or return/);
  assert.equal(state.risk.status, 'draft');
});

test('QSA grants remain scoped to a package and responses stay human-owned', () => {
  let state = action(action(initialState(), 'collect'), 'test');
  state = action(state, 'package');
  state = action(state, 'grant', { role: 'owner' });
  const grantedId = state.grant.packageId;
  state = action(state, 'package');
  assert.notEqual(state.packages.at(-1).id, grantedId);
  assert.equal(readPackage(state, 'qsa').package.id, grantedId);
  state = action(state, 'qsa-request', { role: 'qsa', note: 'Provide the source ticket and owner approval details.' });
  assert.throws(() => action(state, 'respond', { requestId: state.requests[0].id, note: ownerNote }), /owner demo role/);
  assert.throws(() => action(state, 'grant', { role: 'qsa' }), /owner demo role/);
  assert.throws(() => action(state, 'attest', { role: 'qsa', requirement: '8.4.2', note: ownerNote }), /owner demo role/);
});

test('HTTP app serves UI, persists state and rejects unauthorized origins and malformed input', async t => {
  const directory = mkdtempSync(join(tmpdir(), 'pci-evidence-test-'));
  const stateFile = join(directory, 'state.json');
  const app = createApp({ stateFile });
  await new Promise(resolve => app.listen(0, '127.0.0.1', resolve));
  t.after(async () => { await new Promise(resolve => app.close(resolve)); rmSync(directory, { recursive: true }); });
  const url = `http://127.0.0.1:${app.address().port}`;
  let response = await fetch(url);
  assert.equal(response.status, 200);
  assert.match(await response.text(), /PCI OPERATIONS WORKBENCH/);
  for (const asset of ['/styles.css', '/app.js']) assert.equal((await fetch(url + asset)).status, 200);
  response = await fetch(url + '/api/action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'collect', role: 'operator' }) });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).evidence.length, 3);
  const secondApp = createApp({ stateFile });
  await new Promise(resolve => secondApp.listen(0, '127.0.0.1', resolve));
  try {
    const restored = await fetch(`http://127.0.0.1:${secondApp.address().port}/api/state`).then(r => r.json());
    assert.equal(restored.evidence.length, 3);
  } finally { await new Promise(resolve => secondApp.close(resolve)); }
  response = await fetch(url + '/api/action', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://unrelated.example' }, body: '{"action":"reset","role":"operator"}' });
  assert.equal(response.status, 403);
  response = await fetch(url + '/api/action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{broken' });
  assert.equal(response.status, 400);
  response = await fetch(url + '/api/action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: 'null' });
  assert.equal(response.status, 400);
  assert.equal((await fetch(url + '/api/package', { headers: { 'X-Demo-Role': 'qsa' } })).status, 403);
  assert.equal((await fetch(url + '/not-a-file')).status, 404);
  assert.equal((await fetch(url + '/api/state').then(r => r.json())).evidence.length, 3);
});
