import { aspects, type AgentKind, type Aspect } from '@tolva/plugin';
import { z } from 'zod';

/** How triage classifies an idea against the purpose. */
export const triageClasses = ['in-scope', 'non-goal', 'duplicate', 'bug'] as const;

const level = z.enum(['low', 'medium', 'high']);
const weight = z.enum(['critical', 'high', 'normal', 'low']);
const pathWhy = z.object({ path: z.string(), why: z.string() });
const featureId = z.string().regex(/^[a-z0-9][a-z0-9-]*$/);

// Strict structured output (Codex) needs every property required and no open-ended maps, so a
// value a model may leave out is nullable rather than optional and the qualities are fixed keys.
const review = z.object({
  risk: z.object({ level, riskiest: z.array(pathWhy) }).nullable(),
  findings: z.array(
    z.object({
      path: z.string(),
      line: z.int().positive().nullable(),
      severity: level,
      title: z.string(),
      reasoning: z.string(),
      reproduction: z.string().nullable(),
      suggestion: z.string().nullable(),
    }),
  ),
});

const draftModel = z.object({
  purpose: z.object({
    summary: z.string(),
    users: z.string(),
    qualities: z.object(
      Object.fromEntries(aspects.map((aspect) => [aspect, weight])) as Record<
        Aspect,
        typeof weight
      >,
    ),
    nonGoals: z.string(),
  }),
  features: z
    .array(
      z.object({
        id: featureId,
        title: z.string(),
        description: z.string(),
        claims: z.array(z.string()).min(1),
      }),
    )
    .max(40),
  knowledge: z
    .object({ architecture: z.string(), conventions: z.array(z.string()).max(10) })
    .nullable(),
});
const buildRound = z.object({
  summary: z.string(),
  questions: z
    .array(z.object({ id: z.string(), text: z.string(), options: z.array(z.string()).max(5) }))
    .max(5),
  specDraft: z
    .object({
      goal: z.string(),
      scope: z.string(),
      nonGoals: z.string(),
      acceptanceClaims: z.array(z.object({ feature: featureId, claim: z.string() })).max(20),
    })
    .nullable(),
  decisionsRecorded: z.array(z.string()).max(20),
});

const draftedCase = {
  feature: featureId,
  claim: z.string(),
  run: z.string(),
  exit: z.int().nullable(),
  stdout: z.string().nullable(),
  stderr: z.string().nullable(),
};

const draftClaimCases = z.object({
  cases: z.array(z.object(draftedCase)).max(40),
  proposed: z.array(z.object({ ...draftedCase, title: z.string().nullable() })).max(10),
});

const investigateSetup = z.object({
  setup: z.string().nullable(),
  smoke: z
    .array(z.object({ name: z.string(), run: z.string(), stdout: z.string().nullable() }))
    .max(5),
});

const judgeCase = z.object({
  verdict: z.enum(['pass', 'fail']),
  reason: z.string(),
  evidence: z.string().nullable(),
});

const planKey = z
  .string()
  .regex(/^[a-z0-9][a-z0-9-]*$/)
  .max(40);
const planSpec = z.object({
  items: z
    .array(
      z.object({
        key: planKey,
        title: z.string(),
        body: z.string(),
        featureClaims: z.array(z.object({ feature: featureId, claim: z.string() })).max(20),
        dependsOn: z.array(planKey).max(8),
        workType: z.string(),
        diffBudget: z.int().positive(),
      }),
    )
    .min(1)
    .max(8),
});

const implementPlan = z.object({
  claims: z
    .array(z.object({ feature: featureId, claim: z.string(), evidence: z.string() }))
    .max(20),
});

const reproduceBug = z.object({
  tests: z.array(z.object({ path: z.string(), name: z.string() })).max(20),
  cause: z.string(),
});

const classifyWork = z.object({ workType: z.string(), reason: z.string() });

const judgeTradeoff = z.object({
  justified: z.enum(['yes', 'no', 'unclear']),
  reason: z.string(),
});

const draftReleaseNotes = z.object({
  summary: z.string(),
  lines: z.array(z.object({ pull: z.int().positive(), text: z.string() })),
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
  rank: versioned(
    'rank',
    z.object({
      order: z.array(z.string()),
      reasons: z.array(z.object({ id: z.string(), reason: z.string() })),
    }),
  ),
  'triage-idea': versioned(
    'triage-idea',
    z.object({
      classification: z.enum(triageClasses),
      duplicateOf: z.int().positive().nullable(),
      reproduction: z.string().nullable(),
      rationale: z.string(),
    }),
  ),
  'build-round': versioned('build-round', buildRound),
  'draft-claim-cases': versioned('draft-claim-cases', draftClaimCases),
  'investigate-setup': versioned('investigate-setup', investigateSetup),
  'judge-case': versioned('judge-case', judgeCase),
  'plan-spec': versioned('plan-spec', planSpec),
  'implement-plan': versioned('implement-plan', implementPlan),
  'reproduce-bug': versioned('reproduce-bug', reproduceBug),
  'classify-work': versioned('classify-work', classifyWork),
  'judge-tradeoff': versioned('judge-tradeoff', judgeTradeoff),
  'draft-release-notes': versioned('draft-release-notes', draftReleaseNotes),
} satisfies Record<AgentKind, z.ZodType>;

function versioned<T extends z.ZodType>(kind: AgentKind, schema: T): T {
  return schema.meta({ title: `tolva.agent-result.${kind}/v1` });
}
