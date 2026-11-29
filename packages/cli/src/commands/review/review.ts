import { extractJson, type Agent, type AgentResult } from '@tolva/agents';
import type { ModelFinding, ReviewOutcome, ReviewUsage } from '@tolva/core';
import { z } from 'zod';
import { refutePrompt, reviewPrompt, type PullContext } from './prompts.ts';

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
    }),
  ),
});
const refutation = z.object({ verdict: z.enum(['confirmed', 'refuted']), reason: z.string() });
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
  const result = await reviewer.run({
    cwd,
    prompt: input.prompt ?? reviewPrompt(pull),
    ...timeout(input.deadline),
  });
  const parsed = result.ok ? findings.safeParse(extractJson(result.message)) : undefined;
  if (!parsed?.success) {
    const error = result.error ?? 'the reviewer did not return findings as JSON';
    return { status: 'error', ...names, findings: [], refuted: 0, usage: usageOf([result]), error };
  }
  const candidates = parsed.data.findings.slice(0, maxFindings) as ModelFinding[];
  const checked = await Promise.all(candidates.map((finding) => refute(finding, input)));
  const count = (verdict: Verdict) => checked.filter((check) => check.verdict === verdict).length;
  const { summary, risk } = parsed.data;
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
    usage: usageOf([result, ...checked.map((check) => check.result)]),
  };
}

export async function refute(
  finding: ModelFinding,
  { refuter, cwd, pull, deadline }: Pick<ReviewInput, 'refuter' | 'cwd' | 'pull' | 'deadline'>,
) {
  const result = await refuter.run({
    cwd,
    prompt: refutePrompt(finding, pull),
    ...timeout(deadline),
  });
  if (!result.ok) return { verdict: 'unverified' as const, result };
  const answer = refutation.safeParse(extractJson(result.message));
  return {
    verdict:
      answer.success && answer.data.verdict === 'confirmed'
        ? ('confirmed' as const)
        : ('refuted' as const),
    result,
  };
}

function timeout(deadline: number | undefined) {
  return deadline === undefined ? {} : { timeoutMs: Math.max(1, deadline - Date.now()) };
}

export function usageOf(results: AgentResult[]): ReviewUsage {
  return results.reduce(
    (total, { usage }) => ({
      calls: total.calls + 1,
      inputTokens: total.inputTokens + (usage?.inputTokens ?? 0),
      outputTokens: total.outputTokens + (usage?.outputTokens ?? 0),
      costUsd: total.costUsd + (usage?.costUsd ?? 0),
    }),
    { calls: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 },
  );
}
