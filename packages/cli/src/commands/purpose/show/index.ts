import { aspects, countTolerance, type Purpose } from '@tolva/core';
import { exitCodes, type Command } from '../../../runtime/cli/command.ts';
import { nodeFileSystem } from '../../../runtime/git/filesystem.ts';
import { loadPurpose, purposePath } from '../../../runtime/config/purpose.ts';

export interface PurposeView {
  path: string;
  written: boolean;
  summary: string;
  issues: string[];
  qualities: { aspect: string; weight: string; countTolerance: number | null }[];
}

export const purposeShow: Command<PurposeView> = {
  name: 'purpose:show',
  aliases: [],
  scope: 'read',
  summary: 'Show the purpose and the tolerance each quality weight resolves to',
  options: {},
  async run(context) {
    const purpose = await loadPurpose(nodeFileSystem(context.cwd));
    return { result: toView(purpose), effects: [], exitCode: exitCodes.ok };
  },
  render: renderPurpose,
};

function toView(purpose: Purpose | undefined): PurposeView {
  const qualities = aspects.map((aspect) => {
    const weight = purpose?.weights[aspect] ?? 'normal';
    return { aspect, weight, countTolerance: countTolerance(weight) };
  });
  const summary = purpose?.summary ?? '';
  return {
    path: purposePath,
    written: purpose !== undefined,
    summary,
    issues: purpose?.issues ?? [],
    qualities,
  };
}

function renderPurpose(view: PurposeView): string {
  const intro = view.written
    ? view.summary || '(no summary)'
    : `No ${view.path} yet; every quality uses normal.`;
  const rows = view.qualities.map(
    (q) =>
      `  ${q.aspect.padEnd(24)}${q.weight.padEnd(10)}count tolerance ${q.countTolerance ?? '∞'}`,
  );
  const issues =
    view.issues.length > 0 ? ['Issues:', ...view.issues.map((i) => `  ${i}`)].join('\n') : '';
  return [intro, ['Qualities:', ...rows].join('\n'), issues].filter(Boolean).join('\n\n');
}
