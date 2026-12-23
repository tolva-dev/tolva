import { agentKindNames } from '@tolva/plugin';
import { z } from 'zod';
import { agentBilling, agentUsage, agentReport as contractReport } from '../agents/agent-report.ts';
import { agentCall } from '../agents/task-record.ts';
import { origins } from '../flow/change.ts';
import { attemptIndex, attemptResultPayload } from './attempt-payload.ts';
import { improveDeclinedPayload } from './improve-payload.ts';
import { daemonExitPayload } from './daemon-payload.ts';
import { decisionAsked, indicatorValue, signalSnapshot } from './observation-payloads.ts';
import { notificationPayload } from './notification-payload.ts';
import { pullOutcomePayload } from './outcome-payload.ts';
import { recipeResultPayload } from './recipe-payload.ts';
import {
  releaseCandidatePayload,
  releasePublishedPayload,
  releaseVerifiedPayload,
} from './release-payload.ts';
import {
  claimResultPayload,
  differentialResultPayload,
  smokeResultPayload,
} from './runtime-payloads.ts';
import { storagePrunedPayload } from './storage-payload.ts';
import { tradeoffResultPayload } from './tradeoff-payload.ts';
import { writePayload } from './write-payload.ts';

const effect = z.enum(['reject', 'block', 'decide', 'inform']);

const commandRun = z.object({
  command: z.string(),
  args: z.array(z.string()),
  code: z.int(),
  durationMs: z.number().nonnegative().optional(),
  /** The command's output envelope (`schema`, `result`, `effects`, `errors`), or its raw output. */
  envelope: z.unknown(),
});

const judgedFinding = z.object({
  check: z.string(),
  kind: z.string(),
  severity: z.enum(['low', 'medium', 'high']),
  subject: z.string(),
  message: z.string(),
  evidence: z
    .object({ path: z.string().optional(), line: z.int().optional(), url: z.string().optional() })
    .optional(),
  fingerprint: z.string(),
  source: z.enum(['check', 'model']).optional(),
  effect,
  because: z.string().optional(),
});

const finding = z.object({ status: z.string(), finding: judgedFinding });

const verdict = z.object({
  status: z.string(),
  /** Who sent the pull request: `build`, `improve`, `learn`, `dependency`, or `human`. */
  origin: z.enum(origins).optional(),
  verdict: z.enum(['pass', 'fail', 'reject', 'pending', 'needs-decision', 'skipped', 'waiting']),
  /** Finding fingerprints per effect. */
  findings: z.partialRecord(effect, z.array(z.string())),
});

const decisionAnswered = z.object({
  id: z.string(),
  topic: z.string(),
  author: z.string(),
  verb: z.string(),
  argument: z.string().optional(),
  reason: z.string().optional(),
  at: z.string(),
  url: z.string().optional(),
  valid: z.boolean(),
  because: z.enum(['not-an-option', 'no-authority', 'before-version']).optional(),
});

const decisionResolved = z.object({
  id: z.string(),
  topic: z.string(),
  state: z.enum(['answered', 'defaulted', 'superseded']),
  chosen: z.array(z.string()),
  by: z.enum(['rule', 'agent', 'person']),
});

const agentReport = z.object({
  stage: z.string(),
  agent: z.string(),
  outcome: z.enum(['ran', 'error', 'skipped', 'failed']),
  reason: z.string().optional(),
  /** The model that answered, when the runner reported it. */
  model: z.string().optional(),
  usage: agentUsage.extend({ calls: z.int().nonnegative().optional() }).optional(),
  /** How the calls were billed, and the plan's rate-limit windows after the last one. */
  billing: agentBilling.optional(),
  /** The task ids behind this outcome (`agent/task` `task.id`), failed calls included. */
  tasks: z.array(z.string()).optional(),
  /** The agent contract reports behind this outcome, in full: the call itself, then any follow-ups. */
  reports: z.array(anyContractReport()).optional(),
  /** Intents the report proposed that were dropped (schema, kind, policy, limit), with why. */
  dropped: z.array(z.object({ kind: z.string(), reason: z.string() })).optional(),
  /** The outcome of the checks that followed an edit reply; `not-run` for blocked and declined. */
  checks: z.enum(['passed', 'failed', 'refused', 'not-run']).optional(),
  attempt: attemptIndex,
});

/** One agent call: the task without its prompt and attachment text, how it ended, and its checks. */
const agentTask = agentCall.extend({ stage: z.string(), attempt: attemptIndex });

/** A work item the scheduler did not admit, with the limit that stopped it; recorded on change. */
const workLimited = z.object({
  kind: z.string(),
  reason: z.string(),
  /** When the limit lifts, where it is known: the forge quota's reset. */
  until: z.string().optional(),
});

/** A work item still running past its kind's deadline; the daemon stops waiting for it. */
const workStuck = z.object({ kind: z.string(), startedAt: z.string(), deadlineAt: z.string() });

/** The work type a work was classified as for one attempt, how, and the recipe that does it. */
const workClassified = z.object({
  workType: z.string(),
  source: z.enum(['override', 'rule', 'plan', 'judgment', 'default']),
  reason: z.string(),
  recipe: z.string(),
  /** The digest of the free text a judgment read, so the same text is not judged again. */
  digest: z.string().optional(),
});

/** A recorded `rank` result: the order a model gave the candidates whose input has this digest. */
const rankResult = z.object({
  use: z.string(),
  digest: z.string(),
  order: z.array(z.string()),
  reasons: z.array(z.object({ id: z.string(), reason: z.string() })),
});

function anyContractReport() {
  const [first, ...rest] = agentKindNames.map((kind) => contractReport(kind));
  return first ? z.union([first, ...rest]) : z.never();
}

/** The payload schema of each event kind; `v` in the envelope is its version below. */
export const eventPayloads = {
  'command/run': commandRun,
  'signal/snapshot': signalSnapshot,
  finding,
  verdict,
  'decision/asked': decisionAsked,
  'decision/answered': decisionAnswered,
  'decision/resolved': decisionResolved,
  'agent/task': agentTask,
  'agent/report': agentReport,
  write: writePayload,
  'indicator/value': indicatorValue,
  'work/limited': workLimited,
  'work/stuck': workStuck,
  'work/classified': workClassified,
  'rank/result': rankResult,
  'improve/declined': improveDeclinedPayload,
  'pull/outcome': pullOutcomePayload,
  notification: notificationPayload,
  'claim/result': claimResultPayload,
  'smoke/result': smokeResultPayload,
  'differential/result': differentialResultPayload,
  'attempt/result': attemptResultPayload,
  'recipe/result': recipeResultPayload,
  'tradeoff/result': tradeoffResultPayload,
  'release/candidate': releaseCandidatePayload,
  'release/verified': releaseVerifiedPayload,
  'release/published': releasePublishedPayload,
  'storage/pruned': storagePrunedPayload,
  'daemon/exit': daemonExitPayload,
} as const;

export type EventKind = keyof typeof eventPayloads;
export type EventPayload<K extends EventKind> = z.infer<(typeof eventPayloads)[K]>;

export const eventKinds = Object.keys(eventPayloads) as [EventKind, ...EventKind[]];

export const eventVersions: Record<EventKind, number> = {
  'command/run': 1,
  'signal/snapshot': 1,
  finding: 1,
  verdict: 1,
  'decision/asked': 1,
  'decision/answered': 1,
  'decision/resolved': 1,
  'agent/task': 1,
  'agent/report': 1,
  write: 1,
  'indicator/value': 1,
  'work/limited': 1,
  'work/stuck': 1,
  'work/classified': 1,
  'rank/result': 1,
  'improve/declined': 1,
  'pull/outcome': 1,
  notification: 1,
  'claim/result': 1,
  'smoke/result': 1,
  'differential/result': 1,
  'attempt/result': 1,
  'recipe/result': 1,
  'tradeoff/result': 1,
  'release/candidate': 1,
  'release/verified': 1,
  'release/published': 1,
  'storage/pruned': 1,
  'daemon/exit': 1,
};
