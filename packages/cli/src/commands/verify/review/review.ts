import { extractJson, type Agent } from '@tolva/agents';
import type { ModelFinding, ReviewOutcome } from '@tolva/core';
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
}

export async function runReview({
  reviewer,
  refuter,
  cwd,
  pull,
}: ReviewInput): Promise<ReviewOutcome> {
  const names = { reviewer: reviewer.name, refuter: refuter.name };
  const result = await reviewer.run({ cwd, prompt: reviewPrompt(pull) });
  const parsed = result.ok ? findings.safeParse(extractJson(result.message)) : undefined;
  if (!parsed?.success) {
    const error = result.error ?? 'the reviewer did not return findings as JSON';
    return { status: 'error', ...names, findings: [], refuted: 0, error };
  }
  const candidates = parsed.data.findings.slice(0, maxFindings) as ModelFinding[];
  const survived = await Promise.all(
    candidates.map((finding) => survives(finding, refuter, cwd, pull)),
  );
  const confirmed = candidates.filter((_, index) => survived[index]);
  const { summary, risk } = parsed.data;
  return {
    status: 'ran',
    ...names,
    ...(summary && { summary }),
    ...(risk && { risk }),
    findings: confirmed,
    refuted: candidates.length - confirmed.length,
  };
}

async function survives(finding: ModelFinding, refuter: Agent, cwd: string, pull: PullContext) {
  const result = await refuter.run({ cwd, prompt: refutePrompt(finding, pull) });
  const answer = result.ok ? refutation.safeParse(extractJson(result.message)) : undefined;
  return answer?.success ? answer.data.verdict === 'confirmed' : false;
}
