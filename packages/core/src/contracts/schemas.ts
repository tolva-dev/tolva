import { z } from 'zod';
import { change } from '../flow/change.ts';
import { envelope } from '../flow/envelope.ts';
import { repoFacts } from '../facts/facts.ts';
import { policy } from '../flow/policy.ts';
import { signal } from '../signals/signal.ts';
import { task } from '../flow/task.ts';

const schemas = { change, envelope, policy, repoFacts, signal, task };

export type SchemaName = keyof typeof schemas;

export const schemaNames = Object.keys(schemas) as SchemaName[];

export function jsonSchema(name: SchemaName): Record<string, unknown> {
  return z.toJSONSchema(schemas[name]);
}
