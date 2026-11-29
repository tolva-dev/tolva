import { runCheck, staticArtifacts } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { noFacts } from '../check.fixtures.ts';
import { memoryFs } from '../fs.fixtures.ts';
import { sarif } from './index.ts';

const codeql = {
  runs: [
    {
      tool: {
        driver: {
          name: 'CodeQL',
          rules: [
            { id: 'js/redos', properties: { 'security-severity': '7.5', tags: ['security'] } },
          ],
        },
      },
      results: [
        {
          ruleId: 'js/redos',
          message: { text: 'This regular expression can backtrack.\nMore detail' },
          locations: [
            {
              physicalLocation: {
                artifactLocation: { uri: 'src/parse.ts' },
                region: { startLine: 12 },
              },
            },
          ],
          partialFingerprints: { primaryLocationLineHash: 'abc:1' },
        },
      ],
    },
  ],
};
const eslint = {
  runs: [
    {
      tool: {
        driver: {
          name: 'ESLint',
          rules: [{ id: 'no-unused-vars', defaultConfiguration: { level: 'warning' } }],
        },
      },
      results: [
        {
          ruleId: 'no-unused-vars',
          message: { text: "'x' is assigned a value but never used." },
          locations: [
            {
              physicalLocation: {
                artifactLocation: { uri: 'file:///home/runner/work/app/app/src/a.ts' },
                region: { startLine: 3 },
              },
            },
          ],
        },
        { ruleId: 'eqeqeq', level: 'error', message: { text: 'Expected ===' } },
      ],
    },
  ],
};
const own = {
  runs: [
    { tool: { driver: { name: 'tolva' } }, results: [{ ruleId: 'x', message: { text: 'mine' } }] },
  ],
};

async function signals(files: Record<string, string>) {
  const report = await runCheck({
    modules: [sarif],
    fs: memoryFs({ 'src/a.ts': '', 'src/parse.ts': '' }),
    facts: noFacts,
    artifacts: staticArtifacts({ 'tolva-findings': files }),
  });
  return report.aspects.flatMap((a) => a.indicators.flatMap((i) => i.signals));
}

describe('sarif module', () => {
  it('turns results of other tools into security and other findings', async () => {
    const found = await signals({
      'codeql.sarif': JSON.stringify(codeql),
      'eslint.sarif': JSON.stringify(eslint),
      'tolva.sarif': JSON.stringify(own),
      'broken.json': '{',
    });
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
    const moved = JSON.stringify(codeql).replace('"startLine":12', '"startLine":40');
    const [before] = await signals({ 'a.sarif': JSON.stringify(codeql) });
    const [after] = await signals({ 'a.sarif': moved });
    expect(after?.location?.startLine).toBe(40);
    expect(after?.fingerprint).toBe(before?.fingerprint);
  });
});
