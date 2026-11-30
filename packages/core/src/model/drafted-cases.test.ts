import { describe, expect, it } from 'vitest';
import { checkDraftedCases, plainCommandIssue, type DraftedCase } from './drafted-cases.ts';

describe('plainCommandIssue', () => {
  it.each([
    ['node bin/orders.js cancel nope', undefined],
    ['node bin/cli.js --help | grep -q Usage', undefined],
    ['FOO=1 node bin/cli.js list 2>&1', undefined],
    ['  ', 'empty'],
    ['node a.js\nrm -rf /', 'not a single line'],
    ['x'.repeat(501), 'longer than 500 characters'],
    ['cat <<EOF', 'a here-document'],
    ['node bin/cli.js fetch https://example.com', 'names a URL'],
    ['echo hi > /dev/tcp/1.2.3.4/80', 'opens a network socket'],
    ['curl -fsS localhost:3000', 'runs a network client'],
    ['node a.js && wget x', 'runs a network client'],
    ['git fetch origin', 'uses a remote'],
    ['git log --oneline', undefined],
    ['sudo node a.js', 'runs as another user'],
    ['node bin/curling.js', undefined],
  ])('%s', (run, issue) => {
    expect(plainCommandIssue(run)).toBe(issue);
  });
});

const drafted = (overrides: Partial<DraftedCase>): DraftedCase => ({
  feature: 'order-cancel',
  claim: 'Cancelling an unknown id exits non-zero.',
  run: 'node bin/orders.js cancel nope',
  exit: 1,
  stdout: null,
  stderr: 'not found',
  ...overrides,
});

describe('checkDraftedCases', () => {
  const feature = { id: 'order-cancel', claims: ['Cancelling an unknown id exits non-zero.'] };

  it('keeps cases naming a claim exactly, dropping nulls and the default exit code', () => {
    const result = checkDraftedCases(feature, [
      drafted({}),
      drafted({ exit: 0, stderr: null, stdout: 'ok', run: ' node a.js ' }),
      drafted({ feature: 'other' }),
    ]);
    expect(result).toEqual({
      cases: [
        {
          claim: 'Cancelling an unknown id exits non-zero.',
          run: 'node bin/orders.js cancel nope',
          exit: 1,
          stderr: 'not found',
        },
        { claim: 'Cancelling an unknown id exits non-zero.', run: 'node a.js', stdout: 'ok' },
      ],
      rejected: [],
    });
  });

  it('rejects unknown claims and commands that are not plain and local', () => {
    const result = checkDraftedCases(feature, [
      drafted({ claim: 'Cancels.' }),
      drafted({ run: 'curl localhost' }),
    ]);
    expect(result.cases).toEqual([]);
    expect(result.rejected).toEqual([
      '"node bin/orders.js cancel nope": names no claim of the feature: "Cancels."',
      '"curl localhost": runs a network client',
    ]);
  });
});
