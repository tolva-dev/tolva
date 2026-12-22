import type { RecipeResult } from '@tolva/core';
import { at, type Links } from '../../report/links.ts';
import { table } from '../../report/markdown.ts';
import { benchTable } from './bench.ts';

type Step = RecipeResult['steps'][number];
type Attempts = RecipeResult['attempts'][number];
type Attempt = Attempts['attempts'][number];

const icons = { passed: '✅', failed: '❌', skipped: '➖' } as const;
const shownPaths = 5;
const strategies = {
  'best-of': (count: number) => `best of ${count}`,
  retry: (count: number) => `${count} tries`,
  panel: (count: number) => `panel of ${count}`,
  climb: (count: number) => `climb of ${count} rounds`,
} as const;

/** Pure: whether the recipe proved more than one edit passing its checks: a gate, or attempts. */
export function showsEvidence(result: RecipeResult): boolean {
  return result.attempts.length > 0 || result.steps.some((step) => step.evidence.length > 0);
}

/** Pure: the pull request body's evidence block, or '' when the recipe proved no more than its edit. */
export function evidenceBlock(result: RecipeResult | undefined): string {
  if (!result || !showsEvidence(result)) return '';
  return ['**Recipe evidence**', '', ...evidenceLines(result)].join('\n');
}

/**
 * Pure: the recipe's evidence, compact: one row per step with its gate and evidence (paths linked
 * when `links` is given), how each step's attempts were chosen, and the commands behind them.
 */
export function evidenceLines(result: RecipeResult, links?: Links): string[] {
  const rows = result.steps.map((step) => stepRow(step, links));
  const bench = benchTable(result.bench);
  return [
    headerOf(result),
    '',
    ...table(['Step', 'Gate', 'Evidence'], rows),
    '',
    ...(bench.length > 0 ? [...bench, ''] : []),
    ...result.attempts.map(attemptsLine),
    `- Run log: \`tolva operate:log --subject ${result.calls} --kind attempt/result\``,
  ];
}

function headerOf({ recipe, workType, test }: RecipeResult): string {
  const typed = workType ? ` for \`${workType}\`` : '';
  const tests = test
    ? `its tests ran \`${test}\``
    : 'no test command is configured (`revise.test`)';
  return `The \`${recipe}\` recipe${typed}: every gate is code, and ${tests}.`;
}

function stepRow(step: Step, links: Links | undefined): string[] {
  const who = [step.agent, step.attempt === undefined ? undefined : `attempt ${step.attempt}`];
  const name = [`\`${step.step}\``, ...who.filter(Boolean)].join(' · ');
  const gate = `${icons[step.status]} ${step.status}${step.detail ? `: ${step.detail}` : ''}`;
  const evidence = step.evidence.map((each) => evidenceText(each, links)).join('; ');
  return [name, gate, evidence || '—'];
}

function evidenceText(evidence: Step['evidence'][number], links: Links | undefined): string {
  const paths = evidence.paths.slice(0, shownPaths).map((path) => linked(path, links));
  const more = evidence.paths.length - shownPaths;
  const listed = [...paths, ...(more > 0 ? [`${more} more`] : [])].join(', ');
  return `${evidence.kind}: ${evidence.detail}${listed ? ` (${listed})` : ''}`;
}

function linked(path: string, links: Links | undefined): string {
  return links ? at(links, path) : `\`${path}\``;
}

function attemptsLine({ step, strategy, attempts, chosen, skipped }: Attempts): string {
  const kept = chosen === undefined ? '' : `, kept attempt ${chosen}`;
  const each = attempts.map(attemptText).join(' · ');
  const left = skipped ? `; ${skipped.attempts} skipped: ${skipped.reason}` : '';
  return `- \`${step}\` ${strategies[strategy](attempts.length)}${kept}: ${each}${left}`;
}

function attemptText({ index, agent, status, detail, newSignals, diffLines }: Attempt): string {
  const measured = diffLines === undefined ? [] : [signalsText(newSignals), `${diffLines} lines`];
  const failed = status === 'failed' && detail ? [detail] : [];
  return [`${index} ${agent} ${icons[status]}`, ...measured, ...failed].join(', ');
}

function signalsText(newSignals: number | undefined): string {
  return newSignals === undefined ? 'signals not measured' : `${newSignals} new signals`;
}
