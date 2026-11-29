import { runCheck, type ToolFinding } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { noFacts } from '../check.fixtures.ts';
import { memoryFs } from '../fs.fixtures.ts';
import { reportsOf } from '../reports.fixtures.ts';
import { sarif } from './index.ts';

const redos: ToolFinding = {
  tool: 'CodeQL',
  ruleId: 'js/redos',
  security: true,
  severity: 'high',
  message: 'This regular expression can backtrack.',
  uri: 'src/parse.ts',
  line: 12,
  stableKey: 'abc:1',
};
const unused: ToolFinding = {
  tool: 'ESLint',
  ruleId: 'no-unused-vars',
  security: false,
  severity: 'medium',
  message: "'x' is assigned a value but never used.",
  uri: '/home/runner/work/app/app/src/a.ts',
  line: 3,
  stableKey: undefined,
};
const unlocated: ToolFinding = {
  ...unused,
  ruleId: 'eqeqeq',
  severity: 'high',
  message: 'Expected ===',
  uri: undefined,
  line: undefined,
};

async function signals(findings: ToolFinding[]) {
  const report = await runCheck({
    modules: [sarif],
    fs: memoryFs({ 'src/a.ts': '', 'src/parse.ts': '' }),
    facts: noFacts,
    ...reportsOf({ 'tolva-findings': findings }),
  });
  return report.aspects.flatMap((a) => a.indicators.flatMap((i) => i.signals));
}

describe('sarif module', () => {
  it('turns findings into security and other signals located in the repository', async () => {
    const found = await signals([redos, unused, unlocated]);
    expect(
      found.map((s) => [
        s.rule,
        s.severity,
        s.location?.path ?? null,
        s.location?.startLine ?? null,
        s.message,
      ]),
    ).toEqual([
      [
        'sarif/security',
        'high',
        'src/parse.ts',
        12,
        'CodeQL js/redos: This regular expression can backtrack.',
      ],
      ['sarif/findings', 'high', null, null, 'ESLint eqeqeq: Expected ==='],
      [
        'sarif/findings',
        'medium',
        'src/a.ts',
        3,
        "ESLint no-unused-vars: 'x' is assigned a value but never used.",
      ],
    ]);
  });

  it('keeps fingerprints stable when CodeQL results move lines', async () => {
    const [before] = await signals([redos]);
    const [after] = await signals([{ ...redos, line: 40 }]);
    expect(after?.location?.startLine).toBe(40);
    expect(after?.fingerprint).toBe(before?.fingerprint);
  });
});
