import { z } from 'zod';
import { change } from './change.ts';
import { envelope } from './envelope.ts';
import { repoFacts } from './facts.ts';
import { policy } from './policy.ts';
import { signal } from './signal.ts';
import { task } from './task.ts';

const schemas = { change, envelope, policy, repoFacts, signal, task };

export type SchemaName = keyof typeof schemas;

export const schemaNames = Object.keys(schemas) as SchemaName[];

export function jsonSchema(name: SchemaName): Record<string, unknown> {
  return z.toJSONSchema(schemas[name]);
}
