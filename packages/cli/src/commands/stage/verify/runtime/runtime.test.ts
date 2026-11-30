import { describe, expect, it } from 'vitest';
import { pullRequest, verify } from './runtime.fixtures.ts';

const feature = (status: string, claim: string) =>
  `---\nid: greet\nstatus: ${status}\n---\n\n# Greet\n\n## Claims\n\n- ${claim}\n`;
const cases = (claim: string, command: string, extra = '') =>
  `- claim: ${claim}\n  run: ${command}\n${extra}`;

describe('stage:verify claim cases', () => {
  const invariant = {
    'greeting.txt': 'hello\n',
    '.tolva/features/greet.md': feature('invariant', 'Prints hello.'),
    '.tolva/features/greet.cases.yml': cases(
      'Prints hello.',
      'cat greeting.txt',
      '  stdout: hello\n',
    ),
  };

  it('fails a head that breaks an invariant claim, by the cases of the base branch', async () => {
    const { root, head } = await pullRequest(invariant, {
      'greeting.txt': 'bye\n',
      '.tolva/features/greet.cases.yml': cases('Prints hello.', 'true'),
    });
    const { code, out } = await verify(root, head);
    expect(code).toBe(1);
    expect(out).toContain('Claim of invariant `greet` fails: Prints hello.');
    expect(out).toContain('(`cat greeting.txt` stdout does not contain "hello")');
    expect(out).toContain(
      '<b>Claim cases</b> · 1 invariant claim(s) broken, 0 of 1 pass on the head',
    );
  });

  it('skips the cases on this machine without the owner opting in', async () => {
    const { root, head } = await pullRequest(invariant, { 'greeting.txt': 'bye\n' });
    const { code, out } = await verify(root, head, '');
    expect(code).toBe(0);
    expect(out).toContain('<b>Claim cases</b> · skipped');
    expect(out).toContain('`runtime.local: true`');
  });

  it('reports progress on a goal claim after running the setup on base and head', async () => {
    const { root, head } = await pullRequest(
      {
        '.tolva/config.yml': 'verify:\n  runtime:\n    setup: touch built\n',
        '.tolva/features/greet.md': feature('goal', 'Is done.'),
        '.tolva/features/greet.cases.yml': cases('Is done.', 'test -f built && test -f done'),
      },
      { done: '' },
    );
    const { code, out } = await verify(root, head);
    expect(code).toBe(0);
    expect(out).toContain('Claim of goal `greet` now passes: Is done.');
    expect(out).toContain('| pass | fail: exited with 1, expected 0 |');
  });
});
