import { describe, expect, it } from 'vitest';
import { sarif } from './index.ts';
import { parseSarif } from './sarif.ts';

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

describe('SARIF', () => {
  it('reads security severity scores and the first line of the message', () => {
    expect(parseSarif(JSON.stringify(codeql))).toEqual([
      {
        tool: 'CodeQL',
        ruleId: 'js/redos',
        security: true,
        severity: 'high',
        message: 'This regular expression can backtrack.',
        uri: 'src/parse.ts',
        line: 12,
        stableKey: 'abc:1',
      },
    ]);
  });

  it('maps levels to severities and strips file URIs', () => {
    expect(
      parseSarif(JSON.stringify(eslint)).map((f) => [f.ruleId, f.security, f.severity, f.uri]),
    ).toEqual([
      ['no-unused-vars', false, 'medium', '/home/runner/work/app/app/src/a.ts'],
      ['eqeqeq', false, 'high', undefined],
    ]);
  });

  it('skips tolva’s own runs', () => {
    expect(parseSarif(JSON.stringify(own))).toEqual([]);
  });

  it('reads .sarif and .json files of the findings artifact', () => {
    expect(sarif.artifact).toBe('tolva-findings');
    expect(['a.sarif', 'b.json', 'c.txt'].map((path) => sarif.sniff(path, '{}'))).toEqual([
      true,
      true,
      false,
    ]);
  });
});
