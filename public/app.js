let state;
let view = 'overview';
let role = 'operator';
let busy = false;
let pendingReview = null;
const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const date = value => new Date(value).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const badge = value => `<span class="badge ${esc(value)}">${esc(value === 'pass' ? 'CHECK PASSED' : value.toUpperCase())}</span>`;
const latest = (list, requirement) => list.filter(x => x.requirement === requirement).at(-1);
const button = (action, label, expected = 'operator', disabled = false, extra = '') => `<button class="button small ${extra}" data-action="${action}" ${role !== expected || disabled || busy ? 'disabled' : ''}>${label}</button>`;

async function request(path, options = {}) {
  const response = await fetch(path, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Local request failed (${response.status}).`);
  return data;
}
function notify(message, error = false) {
  $('#notice').className = `notice${error ? ' error' : ''}`;
  $('#notice').textContent = message;
}
async function act(action, extra = {}) {
  if (busy) return;
  busy = true; render();
  try {
    state = await request('/api/action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, role, ...extra }) });
    const messages = {
      collect: 'Evidence collected. Three synthetic snapshots stored; one forbidden-field attachment discarded.',
      test: 'Control checks completed. Exceptions create local remediation tickets and simulated owner tasks.',
      draft: 'Risk analysis drafted. Switch to Control owner to review it.',
      package: 'Point-in-time evidence package prepared. Disclosed gaps travel with the package.',
      remediate: 'Remediated fixture selected, not a system change. Collect and retest before owner attestation.',
      advance: 'Demo clock advanced one day. Fresh snapshots collected and due checks executed.',
      'review-risk': 'Human review recorded.', attest: 'Owner attestation recorded. Any matching open remediation ticket is now resolved.',
      grant: 'QSA access granted for two demo days to the latest package.',
      'qsa-request': 'Information request recorded for the owner.', respond: 'Owner response recorded. Independent QSA review remains required.',
      reset: 'Demo reset. Local evidence and decisions cleared.',
      'foundry-review': 'Four real Foundry responses saved. Findings are advisory; owner approval and QSA judgment remain human.',
      'use-foundry-draft': 'Foundry risk draft submitted for owner review. No approval was inferred.'
    };
    notify(messages[action]);
  } catch (error) { notify(error.message, true); }
  finally { busy = false; render(); }
}

function agentWorkflow() {
  const actions = ['collect', 'test', 'draft', 'package'];
  const labels = ['Collect evidence', 'Run control tests', 'Draft risk analysis', 'Prepare QSA package'];
  return `<section class="workflow"><div class="workflow-top"><h2>The evidence-to-assessment chain</h2><span>AGENT AUTONOMY FROM CASE STUDY · SIMULATED EXECUTION</span></div><div class="agent-grid">${state.agents.map((a, i) => `<article class="agent"><div class="agent-index"><span>${['READ', 'EVALUATE', 'DRAFT', 'ORGANIZE'][i]}</span><b>${a.level}</b></div><h3>${a.name}</h3><p>${esc(a.detail)}</p>${button(actions[i], labels[i], 'operator', (i > 0 && !state.evidence.length) || (i > 1 && !state.results.length) || (i === 2 && state.risk?.status === 'approved'))}</article>`).join('')}</div></section>`;
}
function foundryReview() {
  const report = state.foundryReview;
  return `<section class="panel"><div class="section-header"><div><h2>Live Foundry review</h2><p>Four real model-backed agents. Synthetic evidence only. Billable, explicitly triggered.</p></div>${button('foundry-review', busy ? 'Working...' : 'Run Foundry review', 'operator', !state.runtime?.foundryEnabled || !state.results.length)}</div><div class="note">${state.runtime?.foundryEnabled ? 'Azure calls enabled. The controller runs a bounded four-agent chain; model output never changes source systems, closes tickets, attests or approves.' : 'Azure calls disabled. Start the server with PCI_FOUNDRY_ENABLED=true to enable them. The original deterministic demo still works offline.'}</div>${report ? `<p class="smallprint">${esc(date(report.at))} real time · ${(report.durationMs / 1000).toFixed(1)} seconds · ${report.inputTokens} input / ${report.outputTokens} output tokens. Review applies to ${esc(report.evidenceIds.join(', '))}; rerun after changes.</p>${report.agents.map(a => `<article class="review-card"><h3>${esc(a.role)} · v${esc(a.version)}</h3><p>${esc(a.output.summary)}</p>${a.output.findings.map(f => `<p><strong>${esc(f.requirement)} · ${esc(f.status)}</strong> — ${esc(f.reason)}</p>`).join('')}<details><summary>Response provenance and structured output</summary><pre>${esc(JSON.stringify(a, null, 2))}</pre></details></article>`).join('')}<div class="action-row">${button('use-foundry-draft', 'Use Foundry draft for owner review', 'operator', state.risk?.status === 'approved')}</div><p class="smallprint">This submits a draft, never an approval. Review it in Owner reviews. An earlier package is never rewritten.</p>` : '<p class="empty">Collect and test evidence, then request the four-agent review. Failed calls surface an error; no simulated response is substituted.</p>'}</section>`;
}
function overview() {
  const results = state.controls.map(c => latest(state.results, c.id)).filter(Boolean);
  const exceptions = results.filter(r => r.status === 'exception').length;
  const attested = state.controls.filter(c => state.attestations.some(a => a.evidenceId === latest(state.evidence, c.id)?.id)).length;
  const tickets = state.tickets.filter(t => t.status !== 'resolved');
  return `<section class="metrics" aria-label="Demo observations"><div class="metric"><span>Evidence snapshots</span><strong>${state.evidence.length.toString().padStart(2, '0')}</strong><small>Hashed synthetic artifacts</small></div><div class="metric"><span>Latest check exceptions</span><strong>${exceptions.toString().padStart(2, '0')}</strong><small>${results.length} of 3 checks executed</small></div><div class="metric"><span>Owner attestations</span><strong>${attested} <small>/ 3 current</small></strong><small>Human decisions, never inferred</small></div><div class="metric"><span>Assessment packages</span><strong>${state.packages.length.toString().padStart(2, '0')}</strong><small>${state.gaps.length} current readiness gaps</small></div></section>
  ${agentWorkflow()}
  ${foundryReview()}
  <div class="split"><section class="panel"><div class="section-header"><div><h2>Controls in focus</h2><p>Three illustrative checks. Daily cadence in this demo.</p></div><span class="section-caption">READ-ONLY SOURCES</span></div>${state.controls.map(c => { const r = latest(state.results, c.id); return `<article class="control-row"><span class="req">${c.id}</span><div><h3>${c.title}</h3><p>${c.owner} · Every ${c.cadenceDays} day</p><p>${r ? esc(r.reason) : esc(c.check)}</p></div>${badge(r?.status || 'not tested')}</article>`; }).join('')}<div class="note">A passing check is an observation, not PCI compliance. Owners attest to operation; the QSA makes the assessment.</div></section>
  <section class="panel"><div class="section-header"><div><h2>Exception queue</h2><p>Local tickets + simulated Teams notifications</p></div>${badge(tickets.length ? 'open' : 'clear')}</div>${tickets.length ? tickets.map(t => `<article class="ticket"><div class="ticket-top"><strong>${t.id}</strong><span>REQ ${t.requirement}</span></div><p>${esc(t.reason)}</p><small>Assigned to ${t.owner}</small></article>`).join('') : `<p class="empty">${state.results.length ? 'No open remediation tickets.' : 'Run control tests to surface the seeded unauthorized-script exception.'}</p>`}<div class="action-row">${button('remediate', 'Load remediated fixture', 'operator', state.scenario === 'remediated', 'secondary')}</div><p class="smallprint">This selects a pre-authored source snapshot. It cannot change a payment system. Collect → retest → owner attests.</p></section></div>
  <div class="targets"><span class="section-caption">CASE STUDY TARGETS<br>NOT DEMO RESULTS</span><span><strong>60% less</strong> assessment effort (14,000 → 5,600 hours)</span><span><strong>≤ 7 days</strong> internal detection</span><span><strong>Zero</strong> assessor-found failures</span><span><strong>On demand</strong> evidence</span></div>`;
}
function evidence() {
  return `<section class="panel"><div class="section-header"><div><h2>Read-only evidence library</h2><p>SharePoint-style local repository. No SharePoint connection.</p></div>${button('collect', 'Collect fresh snapshots')}</div><div class="note">Fixture reads → allowlisted fields → SHA-256 snapshot hash → local repository. Metadata labels and a forbidden-field filter illustrate governance; they do not enforce Microsoft Purview DLP, retention or immutability.</div><div class="table-wrap"><table><thead><tr><th>ARTIFACT / SOURCE</th><th>REQUIREMENT</th><th>OBSERVED</th><th>PROVENANCE</th></tr></thead><tbody>${state.evidence.slice().reverse().map(e => `<tr><td><strong>${e.id}</strong><small>${e.source}</small><details><summary>Inspect synthetic payload</summary><pre>${esc(JSON.stringify(e.data, null, 2))}</pre></details></td><td>${e.requirement}<small>${e.label}</small></td><td>${date(e.observedAt)}<small>${e.retention}</small></td><td><span class="hash">${e.hash}</span><small>SHA-256 · snapshot, not digital signature</small></td></tr>`).join('') || '<tr><td colspan="4" class="empty">Collect evidence to populate the library.</td></tr>'}</tbody></table></div></section><section class="panel"><h2>Rejected attachments</h2><p class="smallprint">No payload retained. The test attachment contains only a synthetic blocked-field marker, not a card number.</p>${state.quarantine.map(q => `<article class="review-card"><h3>${q.id} · ${q.source}</h3><p>${q.reason}</p></article>`).join('') || '<p class="empty">The collector will demonstrate one rejected attachment per collection.</p>'}</section>`;
}
function reviews() {
  const risk = state.risk;
  return `<section class="panel"><div class="section-header"><div><h2>Targeted risk analysis</h2><p>Requirement 11.6.1 · Agent drafts, human decides${risk?.provenance ? ` · Foundry ${esc(risk.provenance.agent)} v${esc(risk.provenance.version)}` : ' · deterministic template'}</p></div>${badge(risk?.status || 'not drafted')}</div>${risk ? `<dl>${[['Assets', risk.assets], ['Threats', risk.threats], ['Likelihood and impact factors', risk.factors], ['Proposed frequency', risk.frequency], ['Rationale', risk.rationale], ['Validation and review', risk.review]].map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>${risk.decision ? `<div class="note">Owner rationale: ${esc(risk.decision.note)}</div>` : ''}<div class="action-row">${button('approve-risk', 'Approve draft', 'owner', risk.status !== 'draft')}${button('return-risk', 'Return for revision', 'owner', risk.status !== 'draft', 'secondary')}</div>` : '<p class="empty">Run control tests, then use Risk Analysis Drafter to prepare an illustrative draft.</p>'}<div class="note warning">Not legal advice or an approved PCI frequency. A qualified owner must validate the complete targeted risk analysis against PCI DSS 4.0.1, including 12.3.1, before any real use.</div></section>
  <section class="panel"><div class="section-header"><div><h2>Owner attestation tasks</h2><p>Simulated Teams tasks. Fresh passing evidence required.</p></div><span class="section-caption">HUMAN CONTROL OWNER</span></div>${state.controls.map(c => { const e = latest(state.evidence, c.id); const r = latest(state.results, c.id); const a = state.attestations.find(a => a.evidenceId === e?.id); const fresh = e && Date.parse(state.now) - Date.parse(e.observedAt) < 86400000; return `<article class="review-card"><div class="section-header"><h3>${c.id} · ${c.title}</h3>${badge(a ? 'attested' : r?.status || 'awaiting evidence')}</div><p>${c.owner} · ${e ? `${e.id} · ${date(e.observedAt)}` : 'No evidence yet'}</p>${a ? `<p>Statement: ${esc(a.note)}</p>` : `<div class="action-row">${button(`attest:${c.id}`, 'Attest to control operation', 'owner', !fresh || r?.status !== 'pass' || r.evidenceId !== e?.id)}</div>`}</article>`; }).join('')}</section>
  <section class="panel"><h2>Owner notifications</h2>${state.notifications.map(n => `<article class="review-card"><h3>${n.owner}</h3><p>${esc(n.message)}</p><p>${n.surface} · ${date(n.at)}</p></article>`).join('') || '<p class="empty">Exceptions will create local owner notifications here.</p>'}</section>`;
}
function assessor() {
  const p = state.packages.at(-1);
  const access = state.grant && Date.parse(state.now) < Date.parse(state.grant.expiresAt);
  return `<div class="split"><section class="panel"><div class="section-header"><div><h2>Assessor evidence package</h2><p>Point-in-time snapshots, not a compliance opinion</p></div>${p ? badge(p.gaps.length ? 'gaps disclosed' : 'ready for review') : ''}</div>${p ? `<h3>${p.id} · ${date(p.createdAt)}</h3><p class="smallprint">${p.evidence.length} evidence snapshots · ${p.results.length} check results · ${p.attestations.length} recorded attestations</p><div class="note">${p.disclaimer}</div><h3 class="action-row">Disclosed gaps at packaging</h3>${p.gaps.length ? `<ul>${p.gaps.map(g => `<li>${esc(g)}</li>`).join('')}</ul>` : '<p class="smallprint">No gaps in the selected demo workflow. This is not a finding of PCI compliance.</p>'}` : '<p class="empty">Use Assessor Liaison to prepare a package after collecting and testing evidence. Packages disclose incomplete reviews.</p>'}<div class="action-row">${button('package', 'Prepare latest package', 'operator', !state.results.length)}${button('download', 'Download granted JSON', 'qsa', !access, 'secondary')}</div><p class="smallprint">Export contains synthetic evidence, SHA-256 provenance, check results, tickets, risk analysis, attestations and disclosed gaps.</p></section>
  <section class="panel"><h2>Scoped QSA workspace</h2><p class="smallprint">Local workflow gate only. No real guest identity or access control.</p>${state.grant ? `<div class="note">Granted package: <strong>${state.grant.packageId}</strong><br>Expires ${date(state.grant.expiresAt)} · <strong>${access ? 'Active' : 'Expired'}</strong></div>` : '<p class="empty">Owner must explicitly grant package access.</p>'}<div class="action-row">${button('grant', 'Grant 2-day QSA access', 'owner', !p)}</div><p class="smallprint">Access is scoped to the granted package, not automatically to later packages. Each download is recorded in the ledger.</p></section></div>
  <section class="panel"><div class="section-header"><div><h2>Information requests</h2><p>QSA asks; owner responds. No automatic assessor sign-off.</p></div>${button('new-request', 'Request more information', 'qsa', !access)}</div>${state.requests.map(r => `<article class="review-card"><div class="section-header"><h3>${r.id} · ${r.packageId}</h3>${badge(r.status)}</div><p><strong>QSA:</strong> ${esc(r.question)}</p>${r.response ? `<p><strong>Owner:</strong> ${esc(r.response)}</p>` : `<div class="action-row">${button(`respond:${r.id}`, 'Respond to request', 'owner')}</div>`}</article>`).join('') || '<p class="empty">No requests yet. Switch to Independent QSA after access is granted.</p>'}</section>`;
}
function auditView() {
  return `<section class="panel"><div class="section-header"><div><h2>Activity ledger</h2><p>Agent actions and human decisions, with demo-clock timestamps.</p></div><span class="section-caption">${state.audit.length} EVENTS</span></div><div class="note">Persisted locally, not tamper-proof or a production audit system. Role labels are simulated, not verified identities.</div>${state.audit.slice().reverse().map(a => `<article class="ledger-row"><div class="ledger-time">${date(a.at)}<br>${a.id}</div><div><small>${esc(a.actor)}</small><h3>${esc(a.action)}</h3><p>${esc(a.detail)}</p></div></article>`).join('') || '<p class="empty">The ledger starts when you collect evidence.</p>'}</section>`;
}
function render() {
  if (!state) return;
  $('#execution-mode').textContent = state.runtime?.foundryEnabled
    ? 'Live Foundry review enabled (billable). Synthetic sources. No real cardholder data.'
    : 'Offline deterministic workflow. Foundry calls disabled. No real cardholder data.';
  const titles = { overview: ['From evidence to confidence.', 'Collect once. Test continuously. Keep human judgment in the loop.'], evidence: ['Evidence, with provenance.', 'Inspect what was collected, where it came from and what was rejected.'], reviews: ['Judgment stays human.', 'Review the risk analysis and attest to current control evidence.'], assessor: ['Ready for independent review.', 'Package the evidence. Disclose the gaps. Let the QSA decide.'], audit: ['Every handoff, recorded.', 'Follow the chain from a source snapshot to an independent question.'] };
  $('#page-title').textContent = titles[view][0];
  $('#page-description').textContent = titles[view][1];
  $('#clock').textContent = date(state.now);
  $('#advance').disabled = role !== 'operator' || busy;
  $('#reset').disabled = role !== 'operator' || busy;
  document.querySelectorAll('[data-view]').forEach(b => { b.classList.toggle('active', b.dataset.view === view); b.setAttribute('aria-current', b.dataset.view === view ? 'page' : 'false'); });
  $('#content').innerHTML = ({ overview, evidence, reviews, assessor, audit: auditView })[view]();
}
function openReview(action, title, description, extra = {}) {
  pendingReview = { action, ...extra };
  $('#dialog-title').textContent = title;
  $('#dialog-description').textContent = description;
  $('#review-note').value = '';
  $('#review-dialog').showModal();
  $('#review-note').focus();
}
$('#role').addEventListener('change', event => { role = event.target.value; render(); });
document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => { view = b.dataset.view; render(); }));
$('#advance').addEventListener('click', () => act('advance'));
$('#reset').addEventListener('click', () => {
  if (confirm('Clear all local demo evidence, decisions, packages and activity?')) act('reset');
});
$('#cancel-review').addEventListener('click', () => $('#review-dialog').close());
$('#review-form').addEventListener('submit', event => {
  event.preventDefault();
  const note = $('#review-note').value.trim();
  if (note.length < 8) { $('#review-note').setCustomValidity('Enter at least 8 non-whitespace characters.'); $('#review-note').reportValidity(); return; }
  $('#review-note').setCustomValidity('');
  $('#review-dialog').close();
  act(pendingReview.action, { ...pendingReview, note });
});
$('#review-note').addEventListener('input', () => $('#review-note').setCustomValidity(''));
$('#content').addEventListener('click', async event => {
  const target = event.target.closest('[data-action]');
  if (!target || target.disabled) return;
  const action = target.dataset.action;
  if (action === 'approve-risk' || action === 'return-risk') return openReview('review-risk', action === 'approve-risk' ? 'Approve targeted risk analysis' : 'Return targeted risk analysis', 'Record your independent review rationale. This does not certify PCI compliance.', { decision: action === 'approve-risk' ? 'approve' : 'return' });
  if (action.startsWith('attest:')) return openReview('attest', `Attest to ${action.split(':')[1]}`, 'Confirm the evidence and control operation in this synthetic scenario. Your decision resolves a matching remediation ticket only after a passing retest.', { requirement: action.split(':')[1] });
  if (action === 'new-request') return openReview('qsa-request', 'Request more information', 'Describe what you need to form your independent assessment judgment.');
  if (action.startsWith('respond:')) return openReview('respond', 'Respond to the QSA', 'Explain the evidence or clarification. The QSA retains judgment.', { requestId: action.split(':')[1] });
  if (action === 'download') {
    try {
      const data = await request('/api/package', { headers: { 'X-Demo-Role': role } });
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a'); link.href = url; link.download = `${data.id}-synthetic-evidence.json`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      state = await request('/api/state'); render(); notify('Granted synthetic package downloaded. Access recorded in the activity ledger.');
    } catch (error) { notify(error.message, true); }
    return;
  }
  act(action);
});
try { state = await request('/api/state'); render(); }
catch (error) { notify(`Cannot load workspace: ${error.message} Start the local server with npm start, then reload.`, true); $('#content').textContent = ''; }
