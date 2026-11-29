import type { AgentKind } from '@tolva/plugin';
import { z } from 'zod';

const level = z.enum(['low', 'medium', 'high']);
const pathWhy = z.object({ path: z.string(), why: z.string() });

const review = z.object({
  risk: z.object({ level, riskiest: z.array(pathWhy) }).optional(),
  findings: z.array(
    z.object({
      path: z.string(),
      line: z.int().positive().optional(),
      severity: level,
      title: z.string(),
      reasoning: z.string(),
      reproduction: z.string().optional(),
    }),
  ),
});

const draftModel = z.object({
  purpose: z.object({
    summary: z.string(),
    users: z.string(),
    qualities: z.record(z.string(), z.enum(['critical', 'high', 'normal', 'low'])),
    nonGoals: z.string(),
  }),
  features: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
        title: z.string(),
        description: z.string(),
        claims: z.array(z.string()).min(1),
      }),
    )
    .max(40),
});

/** The versioned `result` schema of each kind; its title names the version. */
export const agentResults = {
  review: versioned('review', review),
  'dependency-review': versioned(
    'dependency-review',
    review.extend({ upstream: z.object({ changes: z.string(), touchesUsage: z.boolean() }) }),
  ),
  refute: versioned(
    'refute',
    z.object({ verdict: z.enum(['confirmed', 'refuted']), reason: z.string() }),
  ),
  'draft-model': versioned('draft-model', draftModel),
  'fix-signals': versioned(
    'fix-signals',
    z.object({ resolved: z.array(z.string()), remaining: z.array(z.string()) }),
  ),
  'repair-tests': versioned('repair-tests', z.object({ cause: z.string() })),
  'resolve-conflicts': versioned(
    'resolve-conflicts',
    z.object({
      files: z.array(
        z.object({
          path: z.string(),
          kept: z.enum(['ours', 'theirs', 'both', 'rewritten']),
          why: z.string(),
        }),
      ),
    }),
  ),
} satisfies Record<AgentKind, z.ZodType>;

function versioned<T extends z.ZodType>(kind: AgentKind, schema: T): T {
  return schema.meta({ title: `tolva.agent-result.${kind}/v1` });
}
