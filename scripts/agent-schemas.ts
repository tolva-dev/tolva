import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { format, resolveConfig } from 'prettier';
import { agentSchemas } from '../packages/core/src/agents/agent-schemas.ts';

const target = fileURLToPath(new URL('../packages/plugin/src/agent-schemas.json', import.meta.url));

const options = await resolveConfig(target);
writeFileSync(
  target,
  await format(JSON.stringify(agentSchemas()), { ...options, filepath: target }),
);
