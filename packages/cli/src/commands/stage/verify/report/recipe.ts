import type { RecipeResult } from '@tolva/core';
import { commitUrl } from '../../../../runtime/report/links.ts';
import { evidenceLines, showsEvidence } from '../../../../runtime/recipes/evidence/render.ts';
import type { ReportInput, Section } from './input.ts';

/**
 * The evidence of the recipe tolva opened the pull request with: each step's gate and evidence,
 * linked into the commit it opened, how attempts were chosen, and the run log commands behind it.
 */
export function recipeSection(input: ReportInput): Section | undefined {
  const recipe = input.recipe;
  if (!recipe || !showsEvidence(recipe.result)) return undefined;
  const { result, commit } = recipe;
  const stale = commit !== input.head;
  const pull = input.number === undefined ? '' : ` --pr ${input.number}`;
  return {
    status: allPassed(result) && !stale ? 'pass' : 'info',
    title: 'Recipe evidence',
    result: `${summaryOf(result)}${stale ? ' · stale' : ''}`,
    body: [
      recordedLine(input, commit, stale),
      '',
      ...evidenceLines(result, { forge: input.forge, head: commit }),
      `- Recorded evidence: \`tolva operate:log${pull} --kind recipe/result\``,
    ],
  };
}

function recordedLine(input: ReportInput, commit: string, stale: boolean): string {
  const opened = `Recorded when tolva opened this pull request at ${commitLink(input, commit)}`;
  if (!stale) return `${opened}, the head checked here.`;
  return `${opened}. **Stale**: the head is now ${commitLink(input, input.head)}, and the recipe did not check the commits after ${commitLink(input, commit)}.`;
}

function commitLink(input: ReportInput, commit: string): string {
  return `[\`${commit.slice(0, 7)}\`](${commitUrl(input.forge, commit)})`;
}

function ran(result: RecipeResult) {
  return result.steps.filter((step) => step.status !== 'skipped');
}

function allPassed(result: RecipeResult): boolean {
  return ran(result).every((step) => step.status === 'passed');
}

function summaryOf(result: RecipeResult): string {
  const steps = ran(result);
  const passed = steps.filter((step) => step.status === 'passed').length;
  return `\`${result.recipe}\` · ${passed} of ${steps.length} steps passed`;
}
