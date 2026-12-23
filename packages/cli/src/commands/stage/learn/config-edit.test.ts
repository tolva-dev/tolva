import { describe, expect, it } from 'vitest';
import { withIgnores } from './config-edit.ts';

const entry = { rule: 'a/b', fingerprint: 'f', reason: 'r' };
const long = `  test: ${Array.from({ length: 16 }, () => 'true').join(' && ')}\n`;

describe('withIgnores', () => {
  it.each([
    [
      'appends to an existing list',
      '# tolva\nimprove:\n  wip: 1\n  ignore:\n    - rule: x/y\n',
      '# tolva\nimprove:\n  wip: 1\n  ignore:\n    - rule: x/y\n    - rule: a/b\n      fingerprint: f\n      reason: r\n',
    ],
    [
      'starts a config',
      undefined,
      'improve:\n  ignore:\n    - rule: a/b\n      fingerprint: f\n      reason: r\n',
    ],
    [
      'adds improve to a config without it',
      'land: []',
      'land: []\nimprove:\n  ignore:\n    - rule: a/b\n      fingerprint: f\n      reason: r\n',
    ],
    [
      'adds the list after the other improve settings, before the next section',
      `improve:\n  wip: 6 # open at once\n\n# Revise\nrevise:\n${long}`,
      `improve:\n  wip: 6 # open at once\n  ignore:\n    - rule: a/b\n      fingerprint: f\n      reason: r\n\n# Revise\nrevise:\n${long}`,
    ],
    [
      'appends to a list at the end of a file with no final newline',
      'improve:\n  ignore:\n    - rule: x/y',
      'improve:\n  ignore:\n    - rule: x/y\n    - rule: a/b\n      fingerprint: f\n      reason: r\n',
    ],
  ])('%s, leaving every other line as it was', (_, existing, expected) => {
    expect(withIgnores(existing, [entry])).toBe(expected);
  });

  it('never folds a long reason or a long line elsewhere', () => {
    const reason = `improvement closed unmerged: #490 (${'x '.repeat(60).trim()})`;
    const updated = withIgnores(`improve:\n  wip: 6\nrevise:\n${long}`, [{ rule: 'a/b', reason }]);
    expect(updated).toContain(long);
    expect(updated).toContain(`reason: "${reason}"\n`);
  });

  it('writes a flow-style improve again when it cannot insert text', () => {
    expect(withIgnores('improve: { wip: 1 }\n', [{ rule: 'a/b' }])).toBe(
      'improve: { wip: 1, ignore: [ { rule: a/b } ] }\n',
    );
  });
});
