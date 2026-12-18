import { mkdirSync, writeFileSync } from 'node:fs';
import { createFoundryClient, foundryAgents, agentDefinition, runFoundryReview } from '../src/foundry.js';
import { initialState, applyAction } from '../src/workflow.js';

const action = process.argv[2];
if (!['deploy', 'demo'].includes(action)) throw new Error('Use npm run foundry:deploy or npm run foundry:demo.');
const client = await createFoundryClient();
if (action === 'deploy') {
  for (const agent of foundryAgents) {
    const record = await client.request(`/agents/${agent.name}/versions`, {
      definition: agentDefinition(agent),
      description: `${agent.role} (${agent.level}), synthetic PCI evidence capstone. No tools or source-system writes.`
    });
    console.log(JSON.stringify({ name: record.name, version: record.version, id: record.id }));
  }
} else {
  let state = initialState();
  for (const action of ['collect', 'test']) state = applyAction(state, { action, role: 'operator' });
  const report = await runFoundryReview(state, client, name => console.log(`Invoking ${name}...`));
  mkdirSync(new URL('../.local/', import.meta.url), { recursive: true });
  writeFileSync(new URL('../.local/foundry-report.json', import.meta.url), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({
    agents: report.agents.map(a => ({ name: a.name, version: a.version, durationMs: a.durationMs })),
    inputTokens: report.inputTokens, outputTokens: report.outputTokens, durationMs: report.durationMs,
    report: '.local\\foundry-report.json'
  }, null, 2));
}
