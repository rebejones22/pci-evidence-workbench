import { writeFileSync } from 'node:fs';
import { apiVersion, foundryAgents, agentDefinition } from '../src/foundry.js';

const manifest = {
  apiVersion,
  agents: foundryAgents.map(agent => ({
    name: agent.name,
    description: `${agent.role} (${agent.level}), synthetic PCI evidence capstone. No tools or source-system writes.`,
    definition: agentDefinition(agent)
  }))
};
writeFileSync(new URL('../azure/portal/agent-definitions.json', import.meta.url), `${JSON.stringify(manifest, null, 2)}\n`);
