import { describe, expect, it } from 'vitest';
import {
  casesPath,
  claimCasesSchema,
  judgeCase,
  type CaseRun,
  type ClaimCase,
} from './claim-cases.ts';

const run = (overrides: Partial<CaseRun> = {}): CaseRun => ({
  exitCode: 0,
  stdout: '',
  stderr: '',
  timedOut: false,
  ...overrides,
});
const claimCase = (overrides: Partial<ClaimCase> = {}): ClaimCase => ({
  claim: 'c',
  run: 'true',
  ...overrides,
});

describe('judgeCase', () => {
  it.each([
    ['exit 0 by default', claimCase(), run(), { status: 'pass' }],
    [
      'a non-zero exit by default',
      claimCase(),
      run({ exitCode: 1 }),
      { status: 'fail', reason: 'exited with 1, expected 0' },
    ],
    ['the expected exit', claimCase({ exit: 2 }), run({ exitCode: 2 }), { status: 'pass' }],
    [
      'a signal',
      claimCase(),
      run({ exitCode: null }),
      { status: 'fail', reason: 'exited with a signal, expected 0' },
    ],
    [
      'a timeout',
      claimCase(),
      run({ timedOut: true }),
      { status: 'fail', reason: 'timed out after 30s' },
    ],
    [
      'stdout containing the text',
      claimCase({ stdout: 'ok' }),
      run({ stdout: 'all ok\n' }),
      { status: 'pass' },
    ],
    [
      'stdout missing the text',
      claimCase({ stdout: 'ok' }),
      run({ stdout: 'no' }),
      { status: 'fail', reason: 'stdout does not contain "ok"' },
    ],
    [
      'stderr missing the text',
      claimCase({ exit: 1, stderr: 'not found' }),
      run({ exitCode: 1 }),
      { status: 'fail', reason: 'stderr does not contain "not found"' },
    ],
  ])('judges %s', (_, input, output, expected) => {
    expect(judgeCase(input, output, 30)).toEqual(expected);
  });
});

describe('claim cases', () => {
  it('names the cases file after the feature file', () => {
    expect(casesPath('.tolva/features/order-cancel.md')).toBe(
      '.tolva/features/order-cancel.cases.yml',
    );
  });

  it('rejects a case without a command', () => {
    expect(claimCasesSchema.safeParse([{ claim: 'c' }]).success).toBe(false);
  });
});
