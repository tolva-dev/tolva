import type { CheckReport } from '@tolva/core';

export interface PlannedFile {
  path: string;
  action: 'create' | 'exists';
}

export function initBody(files: PlannedFile[], report: CheckReport): string {
  const created = files
    .filter((file) => file.action === 'create')
    .map((file) => `- \`${file.path}\``);
  const kept = files
    .filter((file) => file.action === 'exists')
    .map((file) => `- \`${file.path}\` (kept)`);
  const rows = report.aspects.flatMap((aspect) =>
    aspect.indicators.map(
      (indicator) => `| ${aspect.id} | \`${indicator.id}\` | ${indicator.value} |`,
    ),
  );
  return [
    'Sets this repository up for [tolva](https://github.com/tolva-dev/tolva).',
    '',
    '## Files',
    '',
    ...created,
    ...kept,
    '',
    '## Before merging',
    '',
    'Edit `.tolva/purpose.md`: the summary, users, non-goals, and above all the quality weights.',
    'The weights decide how much each quality may dip before tolva treats it as a breach.',
    '',
    '## Baseline',
    '',
    '| Aspect | Indicator | Value |',
    '| --- | --- | --- |',
    ...rows,
    '',
    'After merging, the tolva workflow records these values as the first high-water marks, and pull',
    'requests fail only on signals they introduce.',
  ].join('\n');
}
