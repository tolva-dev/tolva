import { join } from 'node:path';
import { parse } from 'yaml';
import {
  apiPolicySchema,
  aspects,
  differentialChecksSchema,
  releasePolicySchema,
  runtimeMethodSchema,
  smokeChecksSchema,
  tierNames,
  tradeoffPolicySchema,
  workKinds,
} from '@tolva/core';
import { z } from 'zod';
import type { RepositoryGuidance } from './guidance.ts';
import { budgetConfig, dailyBudget, writesConfig } from './limits.ts';
import { notificationsConfig } from './notifications.ts';
import { ownerRecipesConfig, repoRecipesConfig } from './recipes.ts';
import { storageConfig } from './storage.ts';

const oneOrMany = z.union([z.string(), z.array(z.string())]);

const landRules = z
  .array(
    z.strictObject({
      match: z
        .strictObject({
          origin: oneOrMany,
          update: oneOrMany,
          author: oneOrMany,
          label: oneOrMany,
          area: oneOrMany,
        })
        .partial(),
      action: z.enum(['merge', 'comment']),
    }),
  )
  .optional();

const localRule = z.strictObject({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
  summary: z.string(),
  files: z.string(),
  pattern: z.string().refine(compiles, 'is not a valid regular expression'),
  message: z.string().optional(),
  aspect: z.enum(aspects).optional(),
  severity: z.enum(['low', 'medium', 'high']).optional(),
  brief: z.string().optional(),
});

const severity = z.enum(['low', 'medium', 'high']);
const verdictRules = z
  .array(
    z.strictObject({
      match: z
        .strictObject({
          check: oneOrMany,
          kind: oneOrMany,
          severity: z.union([severity, z.array(severity)]),
          subject: oneOrMany,
          origin: oneOrMany,
          area: oneOrMany,
        })
        .partial(),
      effect: z.enum(['block', 'decide', 'inform']),
    }),
  )
  .optional();

const originBudget = z
  .number()
  .int()
  .positive()
  .nullable()
  .optional()
  .describe('Changed lines of code; `null` removes the limit.');

const intentTrust = z.enum(['perform', 'record', 'drop']);

export const repoConfig = z.strictObject({
  verdicts: verdictRules,
  intents: z
    .strictObject({
      comment: intentTrust,
      suppress: intentTrust,
      decision: intentTrust,
      followup: intentTrust,
    })
    .partial()
    .optional()
    .describe('How far model intents are trusted per kind; lowers the default, never raises it.'),
  plugins: z.array(z.string()).optional(),
  rules: z.array(localRule).optional(),
  modules: z.record(z.string(), z.unknown()).optional(),
  commands: z.record(z.string(), z.string()).optional(),
  verify: z
    .strictObject({
      patchCoverage: z.number().min(0).max(100).optional(),
      runtime: z
        .strictObject({
          setup: z.string().min(1).optional(),
          timeoutSeconds: z.number().positive().optional(),
          judgeCalls: z.number().int().nonnegative().optional(),
          smoke: runtimeMethodSchema(smokeChecksSchema).optional(),
          differential: runtimeMethodSchema(differentialChecksSchema).optional(),
          fileDifferences: z.boolean().optional(),
        })
        .optional()
        .describe(
          "Runtime methods: a setup run once per worktree, the per-command timeout, the checks, each method's alone or with the origins it runs for, and the `judge-case` calls one run makes. `fileDifferences` files each differential change accepted on a pull request or refused by Improve's guard as a Build idea (off by default).",
        ),
      budget: z
        .strictObject({
          human: originBudget,
          build: originBudget,
          improve: originBudget,
          dependency: originBudget,
        })
        .optional(),
      tradeoff: tradeoffPolicySchema.optional(),
    })
    .optional(),
  agents: z.strictObject({ budget: budgetConfig }).optional(),
  recipes: repoRecipesConfig.describe(
    'Per work type: guidance file, agents and attempts per task kind, budget, and diff limit.',
  ),
  writes: writesConfig,
  review: z
    .strictObject({
      budgetMinutes: z
        .number()
        .positive()
        .optional()
        .describe('Deprecated: lowers `agents.budget.kinds.review.timeoutMs`.'),
      code: z.array(z.string().min(1)).min(1).optional(),
      refuteExternal: z.boolean().optional(),
    })
    .optional(),
  land: landRules,
  areas: z.record(z.string(), z.array(z.string())).optional(),
  improve: z
    .strictObject({
      wip: z.number().int().positive().optional(),
      cooldownDays: z.number().positive().optional(),
      budgets: z.record(z.string(), z.number().int().nonnegative()).optional(),
      ignore: z
        .array(
          z.strictObject({
            rule: z.string().optional(),
            fingerprint: z.string().optional(),
            reason: z.string().optional(),
          }),
        )
        .optional(),
    })
    .optional(),
  build: z
    .strictObject({ wip: z.number().int().positive().optional() })
    .optional()
    .describe(
      '`stage:build --implement`: how many implementation pull requests may be open at once.',
    ),
  features: z
    .strictObject({
      promoteAfter: z.number().int().positive().optional(),
      propose: z.boolean().optional(),
    })
    .optional()
    .describe(
      '`feature:promote`: passing default-branch records in a row each claim needs to promote; `propose`: `feature:cases --pr` also proposes goal claims for behavior no claim states.',
    ),
  record: z
    .strictObject({ runtime: z.boolean().optional() })
    .optional()
    .describe(
      '`quality:record` in the daemon: `runtime` adds `--runtime`, running the claim cases and smoke checks of the recorded default-branch commit. Read from the default branch only.',
    ),
  api: apiPolicySchema
    .optional()
    .describe(
      '`stage:verify`: where the public API starts; breaking changes elsewhere are `api/internal-change`.',
    ),
  release: releasePolicySchema
    .optional()
    .describe(
      "`stage:release` and the daemon's release loop: when a release is due, what makes it major, and its tag prefix and changelog.",
    ),
  triage: z
    .strictObject({ perRun: z.number().int().positive().optional() })
    .optional()
    .describe('`repo:triage`: how many untriaged ideas one run asks the model about.'),
  revise: z
    .strictObject({
      push: z.array(z.enum(['human', 'build', 'improve'])).optional(),
      fix: z.array(z.string()).optional(),
      lockfile: z.string().optional(),
      test: z.string().optional(),
      bench: z
        .string()
        .optional()
        .describe(
          'A shell command that runs the benchmarks and prints a tolva-bench file; the perf recipe runs it on the base and on every change. Read from the default branch only.',
        ),
      profile: z
        .string()
        .optional()
        .describe(
          "A shell command whose output (such as an engine's timings) is attached to the perf recipe's agent task as data. Read from the default branch only.",
        ),
      attempts: z.number().int().positive().optional(),
    })
    .optional(),
  scheduler: z
    .strictObject({
      tiers: z.array(z.enum(tierNames)).optional(),
      defaultingWindowHours: z.number().positive().optional(),
      rank: z
        .strictObject({
          improve: z.boolean(),
          triage: z.boolean(),
          methods: z.boolean(),
          max: z.number().int().min(2),
        })
        .partial()
        .optional(),
    })
    .optional(),
});

export const ownerConfig = z.strictObject({
  plugins: z.array(z.string()).optional(),
  repositories: z
    .array(z.string())
    .optional()
    .describe(
      'Repositories the daemon works on: `owner/name`, cloned from the first forge that clones by slug, or a remote URL a registered forge recognizes, cloned as written.',
    ),
  agents: z
    .strictObject({
      order: z.array(z.string()),
      env: z.array(z.string().regex(/^[A-Za-z_][A-Za-z0-9_]*$/)),
      budget: budgetConfig,
      guidance: z
        .string()
        .describe(
          "Guidance appended to every agent task's instructions; it cannot change the contract.",
        ),
    })
    .partial()
    .optional(),
  recipes: ownerRecipesConfig.describe(
    "Per work type, as in the repository config; limits only lower the repository's.",
  ),
  writes: writesConfig,
  land: landRules,
  scheduler: z
    .strictObject({
      budget: dailyBudget,
      quota: z
        .strictObject({ reserve: z.number().min(0).max(1).optional() })
        .optional()
        .describe(
          "The share of each forge credential's rate limit kept for merge-ready, unblocking, and people-waiting work (default 0.1).",
        ),
      deadlines: z
        .partialRecord(z.enum(workKinds), z.number().positive())
        .optional()
        .describe(
          'Minutes a work item of the kind may run before the daemon reports it stuck and stops waiting for it.',
        ),
    })
    .partial()
    .optional()
    .describe(
      "The daemon's machine-wide limits: a daily model budget over every repository, the forge quota reserve, and the deadlines of running work.",
    ),
  runLog: z.strictObject({ retentionDays: z.number().int().positive().optional() }).optional(),
  storage: storageConfig,
  serve: z
    .strictObject({ token: z.string().min(32).optional(), remoteActions: z.boolean().optional() })
    .optional()
    .describe(
      '`operate:serve`: a fixed action `token` (else a random one per process), and `remoteActions`, which with a token allows owner actions while bound to a non-loopback host.',
    ),
  notifications: notificationsConfig.describe(
    'Where the daemon tells the owner about decisions, and when.',
  ),
  ci: z
    .record(z.string(), z.unknown())
    .optional()
    .describe(
      'Settings per CI provider id, such as `circleci: { token }`; each provider reads its own.',
    ),
  tools: z
    .strictObject({
      fetch: z.boolean().optional(),
      fetchInCi: z.boolean().optional(),
      registryLookups: z.boolean().optional(),
      registryBudgetSeconds: z.number().int().positive().optional(),
    })
    .optional()
    .describe(
      'Local analysis tools: `fetch` lets tolva fetch a pinned package (npx, uvx) that is not installed; `fetchInCi` allows it under `stage:verify --ci`, which otherwise uses the PATH only. `registryLookups: false` stops the package registry metadata lookups `deps/libyear` makes (on by default, cached a day), for offline or air-gapped machines; `registryBudgetSeconds` bounds their total time per run (60 by default).',
    ),
  runtime: z
    .strictObject({
      local: z.boolean().optional(),
      record: z.boolean().optional(),
      judgeCalls: z.number().int().nonnegative().optional(),
    })
    .optional()
    .describe(
      "Runtime methods run the pull request's code: always under `stage:verify --ci`, and on this machine only when `runtime.local` is set, which also lets `stage:verify` re-run a recipe's gates on a head pushed after tolva opened the pull request. `record: false` vetoes a repository's `record.runtime`, so the daemon never runs merged code here. `judgeCalls` caps the `judge-case` calls of one `stage:verify` run; a repository may lower it.",
    ),
  forges: z
    .record(z.string(), z.unknown())
    .optional()
    .describe(
      'Settings per forge provider id, such as `forges.github.app`, `forges.gitlab` (`token`, `tokenPath`, `url`, `answerToken`, `answerTokenPath`, `webhookSecret`, `webhookSecretPath`), or `forges.bitbucket` (`token`, `tokenPath`, `username`); each provider reads and checks its own.',
    ),
  github: z
    .unknown()
    .optional()
    .describe(
      'Deprecated: read as `forges.github` when that is absent; `repo:doctor` asks to move it.',
    ),
});

export type OwnerConfig = z.infer<typeof ownerConfig>;

export interface Config {
  repo: z.infer<typeof repoConfig> | undefined;
  /** The commit `repo` was read from; absent when it is the working tree's. */
  repoRevision?: string | undefined;
  /** The agent guidance at `repoRevision`; absent with the working tree's config. */
  repoGuidance?: RepositoryGuidance | undefined;
  owner: OwnerConfig | undefined;
  issues: ConfigIssue[];
}

export interface ConfigIssue {
  path: string;
  message: string;
}

export interface ConfigSources {
  cwd: string;
  home: string;
  env: Record<string, string | undefined>;
  readFile(path: string): Promise<string>;
}

export async function loadConfig(sources: ConfigSources): Promise<Config> {
  const [repo, owner] = await Promise.all([
    readLayer(repoConfigPath(sources), repoConfig, sources.readFile),
    readLayer(ownerConfigPath(sources), ownerConfig, sources.readFile),
  ]);
  return { repo: repo.value, owner: owner.value, issues: [...repo.issues, ...owner.issues] };
}

export async function loadOwnerConfig(sources: ConfigSources): Promise<OwnerConfig | undefined> {
  return (await readLayer(ownerConfigPath(sources), ownerConfig, sources.readFile)).value;
}

export function repoConfigPath({ cwd }: ConfigSources): string {
  return join(cwd, '.tolva', 'config.yml');
}

export function ownerConfigPath({ home, env }: Pick<ConfigSources, 'home' | 'env'>): string {
  return (
    env.TOLVA_CONFIG ?? join(env.XDG_CONFIG_HOME ?? join(home, '.config'), 'tolva', 'config.yml')
  );
}

/** Repository config from text read elsewhere, such as the default branch through git. */
export function parseRepoConfig(source: string | undefined, path: string) {
  return parseLayer(source, path, repoConfig);
}

async function readLayer<T>(path: string, schema: z.ZodType<T>, read: ConfigSources['readFile']) {
  const source = await read(path).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  });
  return parseLayer(source, path, schema);
}

function parseLayer<T>(source: string | undefined, path: string, schema: z.ZodType<T>) {
  if (source === undefined) return { value: undefined, issues: [] };
  const parsed = schema.safeParse(parseYaml(source) ?? {});
  if (parsed.success) return { value: parsed.data, issues: [] };
  return { value: undefined, issues: [{ path, message: z.prettifyError(parsed.error) }] };
}

function parseYaml(source: string): unknown {
  try {
    return parse(source);
  } catch (error) {
    return { __invalidYaml: error instanceof Error ? error.message : String(error) };
  }
}

function compiles(pattern: string): boolean {
  try {
    new RegExp(pattern);
    return true;
  } catch {
    return false;
  }
}
