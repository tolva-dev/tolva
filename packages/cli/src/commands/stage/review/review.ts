import {
  askTyped,
  type Agent,
  type AgentResult,
  type AgentRun,
  type Validate,
} from '@tolva/agents';
import type { ModelFinding, ReviewOutcome, ReviewUsage } from '@tolva/core';
import { z } from 'zod';
import { reviewPrompt, type PullContext } from './prompts.ts';
import { refute } from './refute.ts';

const findings = z.object({
  summary: z.string().optional(),
  risk: z
    .object({
      level: z.enum(['low', 'medium', 'high']),
      riskiest: z.array(z.object({ path: z.string(), why: z.string() })).default([]),
    })
    .optional(),
  findings: z.array(
    z.object({
      path: z.string(),
      line: z.int().positive().optional(),
      severity: z.enum(['low', 'medium', 'high']),
      title: z.string(),
      reasoning: z.string(),
      reproduction: z.string().optional(),
      suggestion: z.string().optional(),
    }),
  ),
});
const maxFindings = 10;

export interface ReviewInput {
  reviewer: Agent;
  refuter: Agent;
  cwd: string;
  pull: PullContext;
  deadline?: number;
  /** Replaces the code review prompt, as the dependency review does. */
  prompt?: string;
  /** Findings established deterministically; they need no refutation. */
  confirmed?: ModelFinding[];
}

type Verdict = 'confirmed' | 'refuted' | 'unverified';

export async function runReview(input: ReviewInput): Promise<ReviewOutcome> {
  const { reviewer, refuter, cwd, pull } = input;
  const names = { reviewer: reviewer.name, refuter: refuter.name };
  const task = { cwd, prompt: input.prompt ?? reviewPrompt(pull), ...timeout(input.deadline) };
  const parsed = await askTyped(reviewer, task, validator(findings));
  if (!parsed.ok) {
    const { error, results } = parsed;
    return { status: 'error', ...names, findings: [], refuted: 0, usage: usageOf(results), error };
  }
  const candidates = parsed.value.findings.slice(0, maxFindings) as ModelFinding[];
  const checked = await Promise.all(candidates.map((finding) => refute(finding, input)));
  const count = (verdict: Verdict) => checked.filter((check) => check.verdict === verdict).length;
  const { summary, risk } = parsed.value;
  return {
    status: 'ran',
    ...names,
    ...(summary && { summary }),
    ...(risk && { risk }),
    findings: [
      ...(input.confirmed ?? []),
      ...candidates.filter((_, index) => checked[index]?.verdict === 'confirmed'),
    ],
    refuted: count('refuted'),
    unverified: count('unverified'),
    usage: usageOf(
      parsed.results,
      checked.flatMap((check) => check.runs),
    ),
  };
}

/** A zod schema as a validator for typed agent replies. */
export function validator<T>(schema: z.ZodType<T>): Validate<T> {
  return (value) => {
    const parsed = schema.safeParse(value);
    return parsed.success ? { value: parsed.data } : { error: z.prettifyError(parsed.error) };
  };
}

function timeout(deadline: number | undefined) {
  return deadline === undefined ? {} : { timeoutMs: Math.max(1, deadline - Date.now()) };
}

/** Usage of the calls a review made: plain agent results, one call each, and task runs by round. */
export function usageOf(results: AgentResult[], runs: AgentRun[] = []): ReviewUsage {
  const calls = [
    ...results.map(({ usage }) => ({ calls: 1, usage })),
    ...runs.map(({ rounds, usage }) => ({ calls: rounds, usage })),
  ];
  return calls.reduce(
    (total, { calls, usage }) => ({
      calls: total.calls + calls,
      inputTokens: total.inputTokens + (usage?.inputTokens ?? 0),
      outputTokens: total.outputTokens + (usage?.outputTokens ?? 0),
      costUsd: total.costUsd + (usage?.costUsd ?? 0),
    }),
    { calls: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 },
  );
}
