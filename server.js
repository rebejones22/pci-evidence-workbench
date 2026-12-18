import http from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, renameSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { initialState, publicState, applyAction, readPackage, WorkflowError } from './src/workflow.js';
import { createFoundryClient, runFoundryReview } from './src/foundry.js';

const root = dirname(fileURLToPath(import.meta.url));
export function createApp({
  stateFile = join(root, '.local', 'state.json'),
  foundryEnabled = process.env.PCI_FOUNDRY_ENABLED === 'true',
  review = async state => runFoundryReview(state, await createFoundryClient())
} = {}) {
  let state = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : initialState();
  let cloudBusy = false;
  const viewState = () => ({ ...publicState(state), runtime: { foundryEnabled } });
  if (state.schemaVersion !== 1) throw new Error('Unsupported local state version. Move .local\\state.json aside to start a new demo.');
  const persist = next => {
    mkdirSync(dirname(stateFile), { recursive: true });
    writeFileSync(`${stateFile}.tmp`, JSON.stringify(next, null, 2));
    renameSync(`${stateFile}.tmp`, stateFile);
    state = next;
  };
  const json = (res, code, value) => {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(value));
  };
  return http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    try {
      const expectedHost = `127.0.0.1:${req.socket.localPort}`;
      const alternateHost = `localhost:${req.socket.localPort}`;
      if (![expectedHost, alternateHost].includes(req.headers.host)) throw new WorkflowError('Use the localhost demo URL.', 403);
      if (req.headers.origin && ![`http://${expectedHost}`, `http://${alternateHost}`].includes(req.headers.origin)) throw new WorkflowError('Cross-origin access is not allowed.', 403);
      if (req.method === 'GET' && req.url === '/api/state') return json(res, 200, viewState());
      if (req.method === 'GET' && req.url === '/api/package') {
        const result = readPackage(state, req.headers['x-demo-role']);
        persist(result.state);
        res.setHeader('Content-Disposition', `attachment; filename="${result.package.id}-synthetic-evidence.json"`);
        return json(res, 200, result.package);
      }
      if (req.method === 'POST' && req.url === '/api/action') {
        if (!req.headers['content-type']?.startsWith('application/json')) throw new WorkflowError('Send JSON action input.', 415);
        let body = '';
        for await (const chunk of req) {
          body += chunk;
          if (Buffer.byteLength(body) > 16000) throw new WorkflowError('Action input is too large.', 413);
        }
        let input;
        try { input = JSON.parse(body); } catch { throw new WorkflowError('Invalid JSON.', 400); }
        if (cloudBusy) throw new WorkflowError('A Foundry review is running. Wait before changing the workflow.', 409);
        if (input?.action === 'foundry-review') {
          if (!foundryEnabled) throw new WorkflowError('Foundry is disabled. Start with PCI_FOUNDRY_ENABLED=true to permit billable calls.', 409);
          if (input.role !== 'operator') throw new WorkflowError('Only the demo operator can request a billable Foundry review.', 403);
          const reviewedState = state;
          cloudBusy = true;
          try {
            const report = await review(structuredClone(state));
            if (state !== reviewedState) throw new WorkflowError('The workspace changed during review. Run it again against the current state.', 409);
            const next = structuredClone(state);
            next.foundryReview = report;
            next.audit.push({
              id: `EVT-${String(++next.sequence).padStart(3, '0')}`, at: next.now,
              actor: 'Foundry review controller', action: 'Four-agent advisory review completed',
              detail: `${report.durationMs} ms; ${report.inputTokens} input / ${report.outputTokens} output tokens. No source changes, approvals or attestations.`
            });
            persist(next);
          } finally { cloudBusy = false; }
        } else if (input?.action === 'reset') {
          if (input.role !== 'operator') throw new WorkflowError('Only the demo operator can reset.', 403);
          persist(initialState());
        } else persist(applyAction(state, input));
        return json(res, 200, viewState());
      }
      const staticFiles = { '/': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'], '/styles.css': ['styles.css', 'text/css'] };
      if (req.method === 'GET' && Object.hasOwn(staticFiles, req.url)) {
        const [file, type] = staticFiles[req.url];
        res.writeHead(200, { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-cache' });
        return res.end(readFileSync(join(root, 'public', file)));
      }
      json(res, 404, { error: 'Not found.' });
    } catch (error) {
      if (!(error instanceof WorkflowError)) console.error('Demo request failed:', error);
      json(res, error instanceof WorkflowError ? error.status : 500, { error: error instanceof WorkflowError ? error.message : 'Local operation failed. See the server terminal for details.' });
    }
  });
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4173);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be an integer from 1 to 65535.');
  const app = createApp();
  app.on('error', error => { console.error(`Cannot start local demo: ${error.message}`); process.exitCode = 1; });
  app.listen(port, '127.0.0.1', () => console.log(`PCI evidence workbench: http://127.0.0.1:${port}\nSynthetic sources. Foundry calls: ${process.env.PCI_FOUNDRY_ENABLED === 'true' ? 'enabled (billable)' : 'disabled'}. State: .local\\state.json`));
}
