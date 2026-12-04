import { describe, expect, it } from 'vitest';
import { memoryFs } from '../../../../runtime/cli/io.fixtures.ts';
import { readClaimCases } from './cases.ts';

const feature = (status: string) =>
  `---\nid: greet\nstatus: ${status}\n---\n\n# Greet\n\n## Claims\n\n- Prints hello.\n`;
const path = '.tolva/features/greet.cases.yml';
const read = (status: string, cases?: string) =>
  readClaimCases(
    memoryFs({
      '.tolva/features/greet.md': feature(status),
      ...(cases === undefined ? {} : { [path]: cases }),
    }),
  );

describe('readClaimCases', () => {
  it('plans the cases of a checked feature', async () => {
    expect(await read('invariant', '- claim: Prints hello.\n  run: echo hello\n')).toEqual({
      cases: [
        {
          feature: 'greet',
          status: 'invariant',
          path,
          case: { claim: 'Prints hello.', run: 'echo hello' },
        },
      ],
      notes: [],
    });
  });

  it.each([
    ['a feature with no cases file', 'goal', undefined, []],
    ['a feature that is not checked', 'proposed', '- claim: Prints hello.\n  run: x\n', []],
    [
      'cases that are not YAML',
      'goal',
      '- [unclosed',
      [`\`${path}\` is not a list of claim cases`],
    ],
    [
      'cases of the wrong shape',
      'goal',
      'claim: x\n',
      [`\`${path}\` is not a list of claim cases`],
    ],
    [
      'a case naming an unknown claim',
      'goal',
      '- claim: Prints bye.\n  run: echo bye\n',
      [`\`${path}\` names no claim of \`greet\`: "Prints bye."`],
    ],
  ])('plans nothing for %s', async (_case, status, cases, notes) => {
    expect(await read(status, cases)).toEqual({ cases: [], notes });
  });
});
