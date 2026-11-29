import { extractJson, type Agent } from '@tolva/agents';
import { aspects, parseFeature, parsePurpose } from '@tolva/core';
import { z } from 'zod';
import type { FileChange } from '../../git-commit.ts';
import { featureMarkdown, purposeMarkdown } from './templates.ts';

const draftSchema = z.object({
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

export interface Draft {
  purpose?: string;
  features: FileChange[];
  error?: string;
}

export async function draftModel(agent: Agent, cwd: string): Promise<Draft> {
  const result = await agent.run({ cwd, prompt: draftPrompt() });
  const parsed = result.ok ? draftSchema.safeParse(extractJson(result.message)) : undefined;
  if (!parsed?.success)
    return { features: [], error: result.error ?? 'the agent did not return a draft as JSON' };
  const purpose = purposeMarkdown(parsed.data.purpose);
  const features = parsed.data.features
    .map((feature) => ({
      path: `.tolva/features/${feature.id}.md`,
      content: featureMarkdown({ ...feature, status: 'proposed' }),
    }))
    .filter((file) => parseFeature(file.path, file.content).issues.length === 0);
  return { ...(parsePurpose(purpose).issues.length === 0 && { purpose }), features };
}

function draftPrompt(): string {
  return [
    'Read this repository (the current directory) and draft two things for its maintainer to correct.',
    '',
    '1. The purpose: a one or two sentence summary of what it is for and who it is for; who uses it and',
    '   how; a weight for each quality; and what it deliberately does not do. Qualities:',
    `   ${aspects.join(', ')}.`,
    '   Weights: critical (must never get worse), high, normal, low (measured, rarely acted on).',
    '2. The features: what the product does today, as users see it, each with an id in kebab-case, a',
    '   title, a one-sentence description, and claims that can be checked by running the product or',
    '   its tests. Prefer fewer, user-visible features over internal details.',
    '',
    'Base everything on the code, the README, and the tests; do not invent features.',
    'Reply with only a JSON object:',
    '{"purpose":{"summary":"...","users":"...","qualities":{"security":"high"},"nonGoals":"..."},',
    ' "features":[{"id":"order-cancel","title":"...","description":"...","claims":["..."]}]}',
  ].join('\n');
}
