import { describe, expect, it } from 'vitest';
import { providerOutput } from '@tolva/plugin/testing';
import { dartStrictModes } from './strictness.ts';

const options = (text: string) =>
  providerOutput(dartStrictModes, { 'analysis_options.yaml': text }).then((settings) =>
    settings.map((s) => [s.setting, s.line]),
  );
const strict = 'analyzer:\n  language:\n    strict-casts: true\n    strict-inference: true\n';

describe('dart strict modes', () => {
  it('reports each strict mode not set to true, at its line', async () => {
    expect(await options(`include: package:lints/recommended.yaml\n${strict}`)).toEqual([
      ['strict-raw-types', 1],
    ]);
    expect(await options('analyzer:\n  language:\n    strict-casts: false\n')).toEqual([
      ['strict-casts', 3],
      ['strict-inference', 1],
      ['strict-raw-types', 1],
    ]);
  });

  it.each([
    ['another package', 'include: package:very_good_analysis/analysis_options.yaml\n'],
    ['a local file', 'include: base.yaml\n'],
    ['a list with one', 'include:\n  - package:flutter_lints/flutter.yaml\n  - base.yaml\n'],
  ])('leaves options that include %s unknown', async (_, text) => {
    expect(await options(text)).toEqual([]);
  });

  it('reads nothing without analysis_options.yaml', async () => {
    expect(await providerOutput(dartStrictModes, {})).toEqual([]);
  });
});
