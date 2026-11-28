import { z } from 'zod';

export const severities = ['low', 'medium', 'high'] as const;
export const fixabilities = ['deterministic', 'agent', 'none'] as const;

export const location = z.object({
  path: z.string(),
  startLine: z.int().positive().optional(),
  endLine: z.int().positive().optional(),
});

export const signal = z.object({
  rule: z.string(),
  module: z.string(),
  severity: z.enum(severities),
  target: z.object({ kind: z.string(), id: z.string() }),
  location: location.nullable(),
  message: z.string(),
  value: z.record(z.string(), z.unknown()),
  fingerprint: z.string(),
  fixable: z.enum(fixabilities),
});

export type Location = z.infer<typeof location>;
export type Signal = z.infer<typeof signal>;
