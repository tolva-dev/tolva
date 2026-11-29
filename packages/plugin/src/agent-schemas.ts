import type { AgentSchemas } from './agent-contract.ts';
import schemas from './agent-schemas.json' with { type: 'json' };

/** The contract's JSON Schemas, generated from tolva's zod schemas by `pnpm generate:agent-schemas`. */
export const agentSchemas: AgentSchemas = schemas;
