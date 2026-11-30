import {
  agentKindNames,
  agentStatuses,
  blockerKinds,
  intentKinds,
  type AgentKind,
} from '@tolva/plugin';
import { z } from 'zod';
import { intent } from '../agents/agent-report.ts';
import { writePayload } from './write-payload.ts';

const effect = z.enum(['block', 'decide', 'inform']);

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
  verdict: z.enum(['pass', 'fail', 'pending', 'needs-decision', 'skipped', 'waiting']),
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
  usage: z
    .object({
      calls: z.int().nonnegative().optional(),
      inputTokens: z.int().nonnegative(),
      outputTokens: z.int().nonnegative(),
      costUsd: z.number().nonnegative().optional(),
    })
    .optional(),
  /** The agent-contract report of an edit call, and the outcome of the checks that followed. */
  task: z
    .object({ id: z.string(), kind: z.enum(agentKindNames as [AgentKind, ...AgentKind[]]) })
    .optional(),
  status: z.enum(agentStatuses).optional(),
  summary: z.string().optional(),
  blockers: z.array(z.object({ kind: z.enum(blockerKinds), detail: z.string() })).optional(),
  intents: z.array(intent).optional(),
  dropped: z.array(z.object({ kind: z.enum(intentKinds), reason: z.string() })).optional(),
  checks: z.enum(['passed', 'failed', 'refused', 'not-run']).optional(),
});

/** The payload schema of each event kind; `v` in the envelope is its version below. */
export const eventPayloads = {
  'command/run': commandRun,
  finding,
  verdict,
  'decision/answered': decisionAnswered,
  'decision/resolved': decisionResolved,
  'agent/report': agentReport,
  write: writePayload,
} as const;

export type EventKind = keyof typeof eventPayloads;
export type EventPayload<K extends EventKind> = z.infer<(typeof eventPayloads)[K]>;

export const eventKinds = Object.keys(eventPayloads) as [EventKind, ...EventKind[]];

export const eventVersions: Record<EventKind, number> = {
  'command/run': 1,
  finding: 1,
  verdict: 1,
  'decision/answered': 1,
  'decision/resolved': 1,
  'agent/report': 1,
  write: 1,
};
