import type { AgentKind, AgentTask } from '@tolva/agents';
import { casesTask } from '../commands/feature/cases/task.ts';
import { draftTask } from '../commands/repo/init/draft-task.ts';
import { investigateTask } from '../commands/repo/init/investigate-task.ts';
import { triageTask } from '../commands/repo/triage/task.ts';
import { implementTask } from '../commands/stage/build/implement-task.ts';
import { planTask } from '../commands/stage/build/plan-task.ts';
import { roundTask } from '../commands/stage/build/task.ts';
import { fixTask } from '../commands/stage/improve/fix-task.ts';
import { dependencyAttachments } from '../commands/stage/review/dependency/prompt.ts';
import { refuteTask } from '../commands/stage/review/refute.ts';
import { reviewTask } from '../commands/stage/review/review-task.ts';
import { notesTask } from '../commands/stage/release/notes-task.ts';
import { conflictTask, repairTask } from '../commands/stage/revise/repair-tasks.ts';
import { intentTask } from '@tolva/ci/commands/stage/verify/intent/task.ts';
import { judgeTask } from '@tolva/ci/commands/stage/verify/runtime/judge-task.ts';
import { rankTask } from '@tolva/runtime/rank/rank.ts';
import { classifyTask } from '@tolva/runtime/recipes/classify-task.ts';
import { reproduceTask } from '@tolva/runtime/recipes/reproduce-task.ts';

/** Text from outside tolva's code: put in every input a task builder takes. */
export const untrusted = 'UNTRUSTED-SENTINEL';

const u = untrusted;
const revision = { repository: u, head: u, base: u };
const scope = { repository: u, head: u, budget: {} };
const issue = { number: 1, title: u, body: u, labels: [u], author: u } as never;
const pull = { title: u, body: u, diff: u, repository: u, head: u };
const finding = { path: u, line: 1, severity: 'high', title: u, reasoning: u, reproduction: u };
const spec = { goal: u, scope: u, nonGoals: u, acceptanceClaims: [{ feature: u, claim: u }] };
const features = [{ id: u, status: u, title: u, claims: [u] }];
const files = [{ path: u, text: u }];
const signal = {
  location: { path: u, startLine: 1 },
  message: u,
  fingerprint: u,
  target: { id: u },
};
const facts = [
  { update: { name: u, ecosystem: u, from: u, to: u }, upstreamDiff: u, notes: [u], usage: [u] },
];
const feature = { id: u, path: u, title: u, claims: [u] } as never;
const tradeoff = {
  ...{ net: 0, class: 'neutral', band: 0.5, offsets: [], requirements: [], lowered: [] },
  deltas: [{ id: u, unit: u, base: 1, head: 2, delta: 1, score: -0.1, parts: [{ key: u }] }],
  change: [{ id: u, unit: u, value: 1, limit: null }],
} as never;

/** Every agent kind's task, built by its command's own builder from untrusted inputs only. */
export const untrustedTasks: Record<AgentKind, () => AgentTask> = {
  review: () => reviewTask({ pull }),
  'dependency-review': () =>
    reviewTask({
      pull,
      kind: 'dependency-review',
      attachments: dependencyAttachments(facts as never, u),
    }),
  refute: () => refuteTask(finding as never, { pull } as never),
  'draft-model': () => draftTask(revision),
  'fix-signals': () =>
    fixTask({ rule: u, summary: u, brief: u, signals: [signal] } as never, revision),
  'repair-tests': () =>
    repairTask(
      {
        logs: {
          checks: [
            {
              name: u,
              provider: u,
              job: u,
              url: u,
              steps: [{ name: u, lines: { start: 1, end: 2 } }],
              file: u,
            },
            { name: u },
          ],
          index: u,
        },
        logDir: u,
        fixOutput: u,
        fixDiff: u,
        tests: { ok: false, output: u },
      },
      revision,
    ),
  'resolve-conflicts': () => conflictTask([u], revision),
  rank: () =>
    rankTask({
      use: 'improve',
      repo: u,
      version: u,
      purpose: u,
      candidates: [{ id: u, facts: { u } }],
    } as never),
  'triage-idea': () => triageTask(issue, { purpose: u, features: [u], ideas: [issue] }, scope),
  'build-round': () =>
    roundTask(
      {
        purpose: u,
        features: [u],
        idea: issue,
        text: u,
        summary: u,
        comments: [{ author: u, writer: true, createdAt: u, body: u }] as never,
        files,
      },
      { ...scope, round: 1 },
    ),
  'draft-claim-cases': () => casesTask([feature], { ...scope, change: { pull: 1, diff: u } }),
  'investigate-setup': () =>
    investigateTask({ setup: u, smoke: [{ name: u, run: u }] } as never, scope),
  'judge-case': () =>
    judgeTask(
      { claim: u, run: u, judge: u } as never,
      { stdout: u, stderr: u, exitCode: 0, timedOut: false },
      scope,
    ),
  'plan-spec': () =>
    planTask(
      {
        idea: issue,
        spec: { draft: spec, revision: u },
        features,
        files,
        bounds: {
          workTypes: [{ id: u, summary: u, maxDiffBudget: 100 }],
          earlier: { done: [{ key: u, title: u, claims: [] }], over: [{ key: u, title: u }] },
        },
      } as never,
      scope,
    ),
  'classify-work': () =>
    classifyTask({ number: 1, title: u, body: u }, [{ id: u, summary: u }], revision),
  'judge-tradeoff': () =>
    intentTask({ pull: { number: 1, title: u, body: u }, tradeoff, workType: u }, scope),
  'draft-release-notes': () =>
    notesTask(
      { version: u, entries: [{ pull: 1, title: u, url: u, section: 'Fixes', body: u }] },
      scope,
    ),
  'reproduce-bug': () => reproduceTask({ number: 1, title: u, body: u, reproduction: u }, revision),
  'implement-plan': () =>
    implementTask(
      {
        planned: { issue, claims: [{ feature: u, claim: u }] },
        spec: { draft: spec, spec: u },
        features,
        files,
        cases: [],
      } as never,
      revision,
    ),
};
