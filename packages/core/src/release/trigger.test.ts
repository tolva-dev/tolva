import { describe, expect, it } from 'vitest';
import { isSecurityFix, releaseDue } from './trigger.ts';

const quiet = { changes: 2, lines: 10, days: 3, features: [], security: 0, red: false };

describe('releaseDue', () => {
  it.each([
    [quiet, {}, false, []],
    [{ ...quiet, changes: 0, security: 1 }, {}, false, ['nothing merged since the last release']],
    [{ ...quiet, security: 1, red: true }, {}, false, ['the default branch is red']],
    [{ ...quiet, security: 1 }, {}, true, ['1 security fix(es)']],
    [{ ...quiet, security: 1 }, { security: false }, false, []],
    [{ ...quiet, features: ['login'] }, {}, true, ['feature login completed']],
    [quiet, { changes: 2 }, true, ['2 changes']],
    [quiet, { lines: 11 }, false, []],
    [quiet, { lines: 10, days: 3 }, true, ['10 product lines', '3 days since the last release']],
    [{ ...quiet, days: undefined }, { days: 30 }, true, ['never released']],
  ] as const)('%j under %j is due: %s', (facts, policy, due, reasons) => {
    expect(releaseDue(facts, policy)).toEqual({ due, reasons });
  });
});

describe('isSecurityFix', () => {
  it.each([
    ['security: escape names', true],
    ['fix(security): escape names', true],
    ['fix: bump x for CVE-2026-12345', true],
    ['fix: secure defaults', false],
    ['docs: security policy\n\nCVE-2026-12345', false],
  ])('%s is %s', (message, expected) => {
    expect(isSecurityFix(message)).toBe(expected);
  });
});
