import { createHash } from 'node:crypto';

export const agents = [
  { name: 'Evidence Collector', level: 'L4', detail: 'Reads synthetic source snapshots. Maps and hashes evidence; never changes source systems.' },
  { name: 'Control Tester', level: 'L3', detail: 'Runs deterministic checks on a demo schedule. Opens remediation tickets and owner notifications.' },
  { name: 'Risk Analysis Drafter', level: 'L2', detail: 'Prepares a targeted risk analysis. An owner must approve or return it.' },
  { name: 'Assessor Liaison', level: 'L1', detail: 'Assembles a point-in-time package and tracks QSA requests. Makes no compliance judgment.' }
];

export const controls = [
  { id: '6.4.3', title: 'Payment page script inventory', owner: 'Payment engineering', cadenceDays: 1, check: 'Every synthetic script has an inventory entry, authorization and integrity hash.' },
  { id: '8.4.2', title: 'MFA for access into the CDE', owner: 'Identity operations', cadenceDays: 1, check: 'The synthetic configuration enables MFA for all CDE access paths.' },
  { id: '11.6.1', title: 'Payment page change detection', owner: 'Application security', cadenceDays: 1, check: 'The synthetic monitor is enabled and its last observation is at most 24 hours old.' }
];

const clone = value => structuredClone(value);
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
export class WorkflowError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
const requireThat = (condition, message, status = 400) => { if (!condition) throw new WorkflowError(message, status); };

// These fixture adapters deliberately expose no write method or cloud SDK.
export function readSyntheticSources(scenario, now) {
  return [
    { source: 'Defender for Cloud fixture', requirement: '8.4.2', observedAt: now, data: { mfaAllCdeAccess: true, environment: 'synthetic-cde' } },
    { source: 'Payment inventory + change-ticket fixtures', requirement: '6.4.3', observedAt: now, data: { authorizationTicket: {
      id: 'CHG-SYNTHETIC-014', scope: 'merchant-insights.js', status: scenario === 'remediated' ? 'approved' : 'pending'
    }, scripts: [
      { name: 'checkout-core.js', inventoried: true, authorized: true, integrity: 'sha384-SYNTHETIC-CORE' },
      { name: 'merchant-insights.js', inventoried: true, authorized: scenario === 'remediated', integrity: 'sha384-SYNTHETIC-INSIGHTS' }
    ] } },
    { source: 'Sentinel observation fixture', requirement: '11.6.1', observedAt: now, data: { enabled: true, lastObservation: now, unexpectedChanges: 0 } },
    { source: 'Ticket attachment fixture', requirement: '6.4.3', observedAt: now, data: { cardholderData: 'SYNTHETIC_BLOCKED_FIELD_NO_ACCOUNT_NUMBER' } }
  ];
}

export function initialState() {
  return {
    schemaVersion: 1, now: new Date().toISOString(), scenario: 'baseline',
    evidence: [], quarantine: [], results: [], tickets: [], notifications: [],
    risk: null, attestations: [], packages: [], requests: [], grant: null,
    audit: [], sequence: 0
  };
}
function id(state, prefix) { return `${prefix}-${String(++state.sequence).padStart(3, '0')}`; }
function audit(state, actor, action, detail) {
  state.audit.push({ id: id(state, 'EVT'), at: state.now, actor, action, detail });
}
function role(input, expected) {
  requireThat(input.role === expected, `Switch to the ${expected} demo role for this action.`, 403);
}
function text(value, label) {
  requireThat(typeof value === 'string' && value.trim().length >= 8 && value.length <= 2000, `${label} must contain 8–2,000 characters.`);
  return value.trim();
}
function activeEvidence(state, requirement) {
  return state.evidence.filter(e => e.requirement === requirement).at(-1);
}
function latestResult(state, requirement) {
  return state.results.filter(r => r.requirement === requirement).at(-1);
}
function currentPass(state, requirement) {
  const result = latestResult(state, requirement);
  const evidence = activeEvidence(state, requirement);
  return result?.status === 'pass' && result.evidenceId === evidence?.id &&
    Date.parse(state.now) - Date.parse(evidence.observedAt) < 86400000;
}
function collect(state) {
  for (const snapshot of readSyntheticSources(state.scenario, state.now)) {
    if ('cardholderData' in snapshot.data) {
      state.quarantine.push({ id: id(state, 'HOLD'), at: state.now, source: snapshot.source, reason: 'Forbidden cardholder-data field. Payload discarded; not copied to the evidence repository.' });
      continue;
    }
    state.evidence.push({ id: id(state, 'EVD'), ...snapshot, hash: digest(snapshot), label: 'Confidential - PCI', retention: `Assessment ${new Date(state.now).getUTCFullYear()} (metadata only)` });
  }
  audit(state, 'Evidence Collector (L4)', 'Evidence collected', '3 allowlisted synthetic snapshots stored; 1 attachment rejected by illustrative field filter. Not production DLP.');
}
function runTests(state, dueOnly = false) {
  requireThat(state.evidence.length > 0, 'Collect evidence before running control tests.');
  let count = 0;
  for (const control of controls) {
    const previous = latestResult(state, control.id);
    if (dueOnly && previous && Date.parse(state.now) - Date.parse(previous.at) < control.cadenceDays * 86400000) continue;
    const e = activeEvidence(state, control.id);
    requireThat(e, `Missing evidence for ${control.id}.`);
    const fresh = Date.parse(state.now) - Date.parse(e.observedAt) < 86400000;
    const pass = fresh && (control.id === '6.4.3'
      ? e.data.authorizationTicket.status === 'approved' && e.data.scripts.every(s => s.inventoried && s.authorized && s.integrity)
      : control.id === '8.4.2' ? e.data.mfaAllCdeAccess
        : e.data.enabled && Date.parse(state.now) - Date.parse(e.data.lastObservation) <= 86400000);
    const reason = !fresh ? 'Evidence is stale. Collect a fresh snapshot; no pass inferred.' : pass
      ? 'Synthetic check passed. Human attestation still required.'
      : 'merchant-insights.js is not authorized in the synthetic payment page inventory.';
    state.results.push({ id: id(state, 'TST'), requirement: control.id, evidenceId: e.id, at: state.now, status: pass ? 'pass' : 'exception', reason });
    if (!pass) {
      let ticket = state.tickets.find(t => t.requirement === control.id && t.status !== 'resolved');
      if (!ticket) {
        ticket = { id: id(state, 'REM'), requirement: control.id, owner: control.owner, status: 'open', openedAt: state.now, reason };
        state.tickets.push(ticket);
        state.notifications.push({ id: id(state, 'TASK'), at: state.now, owner: control.owner, message: `${ticket.id}: ${reason}`, surface: 'Simulated Teams owner task' });
      }
    }
    count++;
  }
  audit(state, 'Control Tester (L3)', dueOnly ? 'Scheduled cadence executed' : 'Control tests executed', `${count} checks. No configuration or source-system changes.`);
}
function packageGaps(state) {
  const gaps = [];
  for (const c of controls) {
    if (!currentPass(state, c.id)) gaps.push(`${c.id}: no current passing check`);
    const e = activeEvidence(state, c.id);
    if (!state.attestations.some(a => a.requirement === c.id && a.evidenceId === e?.id)) gaps.push(`${c.id}: current evidence not attested`);
  }
  if (state.risk?.status !== 'approved') gaps.push('Targeted risk analysis not owner-approved');
  if (state.tickets.some(t => t.status !== 'resolved')) gaps.push('Unresolved remediation tickets');
  return gaps;
}
export function publicState(state) {
  return { ...clone(state), agents, controls, gaps: packageGaps(state) };
}
export function applyAction(original, input) {
  requireThat(input && typeof input === 'object', 'Action input is required.');
  const state = clone(original);
  switch (input.action) {
    case 'collect':
      role(input, 'operator'); collect(state); break;
    case 'test':
      role(input, 'operator'); runTests(state); break;
    case 'advance':
      role(input, 'operator');
      state.now = new Date(Date.parse(state.now) + 86400000).toISOString();
      collect(state); runTests(state, true);
      break;
    case 'remediate':
      role(input, 'operator');
      state.scenario = 'remediated';
      audit(state, 'Demo operator', 'Fixture scenario selected', 'Selected a pre-authored remediated snapshot. No agent changed any source configuration. Collect and retest to observe it.');
      break;
    case 'draft':
      role(input, 'operator');
      requireThat(state.results.length, 'Run control tests before drafting a targeted risk analysis.');
      requireThat(state.risk?.status !== 'approved', 'This analysis is already approved. Reset the demo to begin another assessment.');
      state.risk = {
        id: state.risk?.id || id(state, 'TRA'), status: 'draft', at: state.now, requirement: '11.6.1',
        assets: 'Synthetic merchant checkout pages across the demo CDE.',
        threats: 'Unauthorized scripts, malicious page changes and delayed detection.',
        factors: 'Internet-facing payment pages, frequent releases and a large merchant population increase exposure.',
        frequency: 'Proposed daily change-detection evaluation; retain continuous observation where available.',
        rationale: 'Daily review limits the delay between an observed page change and owner triage in this scenario.',
        review: 'Owner must validate scope, threat assumptions and frequency against PCI DSS 4.0.1 and the QSA; review at least annually and after material change.',
        decision: null
      };
      audit(state, 'Risk Analysis Drafter (L2)', 'Risk analysis drafted', 'Illustrative targeted analysis for 11.6.1. Not an approved frequency or compliance determination.');
      break;
    case 'use-foundry-draft': {
      role(input, 'operator');
      const report = state.foundryReview;
      requireThat(report && controls.every(c => report.evidenceIds.includes(activeEvidence(state, c.id)?.id)) &&
        report.demoAt === state.now, 'Run a new Foundry review for the current evidence and demo clock first.');
      requireThat(state.risk?.status !== 'approved', 'The approved analysis cannot be replaced by an agent.');
      const drafter = report.agents.find(a => a.name === 'risk-analysis-drafter');
      requireThat(drafter?.output.riskDraft, 'No validated Foundry risk draft is available.');
      state.risk = {
        ...clone(drafter.output.riskDraft),
        id: state.risk?.id || id(state, 'TRA'), status: 'draft', at: state.now,
        requirement: '11.6.1', decision: null,
        provenance: { agent: drafter.name, version: drafter.version, responseId: drafter.responseId }
      };
      audit(state, 'Demo operator', 'Foundry draft submitted for human review', `${drafter.name}:${drafter.version}; response ${drafter.responseId}. Not an approval or attestation.`);
      break;
    }
    case 'review-risk':
      role(input, 'owner');
      requireThat(state.risk?.status === 'draft', 'A draft analysis is required.');
      requireThat(['approve', 'return'].includes(input.decision), 'Choose approve or return.');
      state.risk.decision = { at: state.now, note: text(input.note, 'Review rationale'), by: 'Demo control owner' };
      state.risk.status = input.decision === 'approve' ? 'approved' : 'returned';
      audit(state, 'Control owner (human demo role)', `Risk analysis ${state.risk.status}`, state.risk.decision.note);
      break;
    case 'attest': {
      role(input, 'owner');
      requireThat(controls.some(c => c.id === input.requirement), 'Unknown requirement.');
      requireThat(currentPass(state, input.requirement), 'Attestation requires fresh evidence and a passing test for this requirement.');
      const evidence = activeEvidence(state, input.requirement);
      requireThat(!state.attestations.some(a => a.evidenceId === evidence.id), 'This evidence is already attested.');
      const note = text(input.note, 'Attestation statement');
      state.attestations.push({ id: id(state, 'ATT'), requirement: input.requirement, evidenceId: evidence.id, at: state.now, by: 'Demo control owner', note });
      for (const t of state.tickets.filter(t => t.requirement === input.requirement && t.status !== 'resolved')) {
        t.status = 'resolved'; t.resolvedAt = state.now; t.resolutionEvidenceId = evidence.id;
      }
      audit(state, 'Control owner (human demo role)', `Attested ${input.requirement}`, note);
      break;
    }
    case 'package': {
      role(input, 'operator');
      requireThat(state.evidence.length && state.results.length, 'Collect and test evidence before preparing a package.');
      const p = {
        id: id(state, 'PKG'), createdAt: state.now, label: 'Confidential - PCI', synthetic: true,
        scope: controls.map(c => c.id), gaps: packageGaps(state),
        disclaimer: 'Synthetic evidence only. Selected illustrative checks, not a complete PCI DSS assessment. QSA retains independent judgment.',
        evidence: controls.map(c => activeEvidence(state, c.id)),
        results: controls.map(c => latestResult(state, c.id)),
        tickets: clone(state.tickets), risk: clone(state.risk), attestations: clone(state.attestations)
      };
      state.packages.push(p);
      audit(state, 'Assessor Liaison (L1)', 'Evidence package prepared', `${p.id}: immutable local snapshot; ${p.gaps.length} disclosed gaps. No assessment opinion.`);
      break;
    }
    case 'grant':
      role(input, 'owner');
      requireThat(state.packages.length, 'Prepare a package before granting QSA access.');
      state.grant = { packageId: state.packages.at(-1).id, grantedAt: state.now, expiresAt: new Date(Date.parse(state.now) + 2 * 86400000).toISOString() };
      audit(state, 'Control owner (human demo role)', 'Demo QSA access granted', `${state.grant.packageId}; expires ${state.grant.expiresAt}. Local workflow gate, not Entra guest access.`);
      break;
    case 'qsa-request':
      role(input, 'qsa'); assertQsaAccess(state);
      state.requests.push({ id: id(state, 'RFI'), packageId: state.grant.packageId, at: state.now, question: text(input.note, 'Information request'), status: 'open', response: null });
      audit(state, 'QSA (human demo role)', 'Information requested', state.requests.at(-1).question);
      break;
    case 'respond': {
      role(input, 'owner');
      const request = state.requests.find(r => r.id === input.requestId);
      requireThat(request?.status === 'open', 'An open information request is required.');
      request.response = text(input.note, 'Owner response'); request.status = 'answered';
      audit(state, 'Control owner (human demo role)', 'Information request answered', `${request.id}: ${request.response}. QSA must independently review.`);
      break;
    }
    default: throw new WorkflowError('Unknown action.', 400);
  }
  return state;
}
export function assertQsaAccess(state) {
  requireThat(state.grant && Date.parse(state.now) < Date.parse(state.grant.expiresAt), 'QSA access is absent or expired. Ask the owner to grant time-bound access.', 403);
}
export function readPackage(original, actor) {
  role({ role: actor }, 'qsa');
  assertQsaAccess(original);
  const state = clone(original);
  const p = state.packages.find(p => p.id === state.grant.packageId);
  requireThat(p, 'The granted package is unavailable.', 404);
  audit(state, 'QSA (human demo role)', 'Evidence package downloaded', p.id);
  return { state, package: clone(p) };
}
