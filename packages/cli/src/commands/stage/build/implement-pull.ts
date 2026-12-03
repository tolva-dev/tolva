import type { AgentReport } from '@tolva/agents';
import type { Classification, RecipeResult } from '@tolva/core';
import { evidenceBlock } from '../../../runtime/recipes/evidence/render.ts';
import type { Issue } from '@tolva/forge';
import { sameClaim, type ImplementContext } from './implement-context.ts';

type Evidence = AgentReport<'implement-plan'>['result']['claims'];

/** How a passing implementation was checked, for the pull request body. */
export interface Checked {
  /** The `revise.test` command that passed, or undefined when none is configured. */
  test: string | undefined;
  /** The agent's notes, rendered: summary, changes against the diff, follow-ups. */
  notes: string;
  /** The work type the planned issue was classified as, and the recipe that did it. */
  typed: { classification: Classification; recipe: string };
  /** The recipe's steps, gates, and attempts, shown when it proved more than the edit. */
  evidence?: RecipeResult | undefined;
}

/** Pure: the implementation pull request's title, from the planned issue's. */
export function implementTitle(issue: Issue): string {
  return `feat: ${issue.title.charAt(0).toLowerCase()}${issue.title.slice(1)}`;
}

/** Pure: the body: the claims with the agent's evidence and their cases, the checks, the links. */
export function implementBody(
  context: ImplementContext,
  evidence: Evidence,
  checked: Checked,
): string {
  const { issue, idea, key } = context.planned;
  return [
    `Implements #${issue.number} (\`${key}\`), planned from #${idea}: ${issue.title}.`,
    ['**Claims to make pass**', '', ...claimLines(context, evidence)].join('\n'),
    madeBy(checked.test),
    typedBy(issue.number, checked.typed),
    evidenceBlock(checked.evidence),
    checked.notes,
    `Closes #${issue.number}\nRefs #${idea}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

function claimLines({ planned, cases }: ImplementContext, evidence: Evidence): string[] {
  if (planned.claims.length === 0) return ['_None._'];
  return planned.claims.flatMap((claim) => {
    const shown = evidence.find((each) => sameClaim(claim, each.feature, each.claim));
    const found = cases.find((each) => sameClaim(claim, each.feature, each.claim));
    return [
      `- \`${claim.feature}\`: ${claim.claim}`,
      `  - Evidence: ${shown?.evidence ?? '_not stated by the agent_'}`,
      found
        ? `  - Claim case: \`${found.path}\`, run by Verify on this pull request`
        : '  - Claim case: none yet',
    ];
  });
}

function madeBy(test: string | undefined): string {
  const tests = test ? `\`${test}\` passes` : 'no test command is configured (`revise.test`)';
  return [
    'Made by `tolva stage:build --implement` with an agent working on the planned issue, then',
    `checked: no test was weakened and ${tests}. Claim cases are not run locally; Verify runs`,
    'them on this pull request. Review the change as you would a contributor’s.',
  ].join('\n');
}

function typedBy(issue: number, { classification, recipe }: Checked['typed']): string {
  const { workType, source, reason } = classification;
  return [
    `**Work type** \`${workType}\` (${source}: ${reason}), done by the \`${recipe}\` recipe.`,
    `\`/tolva type <work-type>\` on #${issue} changes it for a later implementation.`,
  ].join(' ');
}
