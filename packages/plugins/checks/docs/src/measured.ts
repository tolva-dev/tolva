import { rawValueRule, type MeasuredFile } from '@tolva/plugin';

export const commentDensity = percentValue({
  id: 'docs/comment-density',
  summary:
    'Comment lines over comment and code lines of non-test, non-generated sources, in percent (raw value)',
  aspect: 'maintainability',
  of: (files) =>
    percent(
      sum(files.map((file) => file.comment)),
      sum(files.map((file) => file.comment + file.code)),
    ),
});

export const docCoverage = percentValue({
  id: 'docs/doc-coverage',
  summary:
    'Exported functions of non-test, non-generated sources with a doc comment or docstring, in percent (raw value)',
  aspect: 'usability',
  of: (files) => {
    const exported = files.flatMap((file) => file.functions).filter((fn) => fn.exported);
    return percent(exported.filter((fn) => fn.documented).length, exported.length);
  },
});

interface PercentSpec {
  id: string;
  summary: string;
  aspect: 'maintainability' | 'usability';
  of(files: MeasuredFile[]): number | undefined;
}

/** A raw percentage over the engine's files, higher is better. */
function percentValue(spec: PercentSpec) {
  return rawValueRule({ ...spec, unit: '%', direction: 'up' });
}

/** `part` over `whole` in percent with two decimals; no value without a whole. */
function percent(part: number, whole: number): number | undefined {
  return whole === 0 ? undefined : Math.round((part * 10_000) / whole) / 100;
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
