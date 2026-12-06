import { describe, expect, it } from 'vitest';
import { optedIn, payloadsOf, pullRequest, verify } from './runtime.fixtures.ts';

const config = (checks: string, setup = '') => ({
  '.tolva/config.yml': `verify:\n  runtime:\n${setup}    differential:\n${checks}`,
});
const upperCheck = [
  '- name: upper',
  '  run: sh upper.sh {input}',
  "  inputs: 'fixtures/*.txt'",
  '  compare: stdout',
  '  normalize:',
  "    - { pattern: 'took \\d+ ms', replace: 'took N ms' }",
];
const indented = (lines: string[], by: string) => lines.map((line) => `${by}${line}\n`).join('');
const upperScript = {
  'upper.sh': 'tr a-z A-Z < "$1"\necho "took $$ ms"\n',
  'fixtures/a.txt': 'abc\n',
  'fixtures/b.txt': 'xyz\n',
};
const upper = { ...upperScript, ...config(indented(upperCheck, '      ')) };
const upperForPeople = {
  ...upperScript,
  ...config(`      origins: [human]\n      checks:\n${indented(upperCheck, '        ')}`),
};

const refactor = 'tolva/improve/complexity-long-function';

describe('stage:verify differential checks', () => {
  it('asks for a decision when an improve change alters the output for an input', async () => {
    const { root, head } = await pullRequest(upper, {
      'upper.sh': 'tr a-y A-Y < "$1"\necho "took 1 ms"\n',
      'fixtures/b.txt': 'abc\n',
    });
    const { code, out, events } = await verify(root, head, optedIn, refactor);
    expect(code).toBe(3);
    expect(payloadsOf(events, 'differential/result')).toEqual([
      { name: 'upper', input: 'fixtures/a.txt', result: 'same' },
      { name: 'upper', input: 'fixtures/b.txt', result: 'changed', reason: 'stdout differs' },
    ]);
    expect(out).toContain(
      'Differential check `upper` on `fixtures/b.txt` differs from the base (stdout differs)',
    );
    expect(out).toContain('<b>Differential checks</b> · 1 of 2 differ from the base');
    expect(out).toContain('| upper | `fixtures/a.txt` | same |');
    expect(out).toContain('| upper | `fixtures/b.txt` | changed: stdout differs |');
    expect(out).toContain('```diff\n@@ line 1 @@\n- XYZ\n+ XYz\n```');
  });

  it('only informs about a changed output in a human change listed among its origins', async () => {
    const { root, head } = await pullRequest(upperForPeople, { 'upper.sh': 'cat "$1"\n' });
    const { code, out } = await verify(root, head);
    expect(code).toBe(0);
    expect(out).toContain('Differential check `upper` on `fixtures/a.txt` differs from the base');
    expect(out).toContain('<b>Differential checks</b> · 2 of 2 differ from the base');
  });

  it('compares the files a command writes, after each side runs its setup', async () => {
    const write = 'sh gen.sh {out}';
    const { root, head } = await pullRequest(
      {
        'gen.sh': 'cp built "$1/report.txt"; echo made\n',
        ...config(
          `      - name: report\n        run: ${write}\n        compare: files\n`,
          '    setup: printf "v1\\n$PWD\\n" > built\n',
        ),
      },
      { 'gen.sh': 'cp built "$1/report.txt"; echo extra >> "$1/report.txt"; echo made\n' },
    );
    const { code, out } = await verify(root, head, optedIn, refactor);
    expect(code).toBe(3);
    expect(out).toContain('| report | — | changed: files differ: `report.txt` |');
    expect(out).toContain('@@ report.txt @@\n@@ line 3 @@\n+ extra');
  });

  it('passes a head whose output matches the base', async () => {
    const { root, head } = await pullRequest(upper, { 'other.txt': '' });
    const { code, out } = await verify(root, head, optedIn, refactor);
    expect(code).toBe(0);
    expect(out).toContain('<b>Differential checks</b> · 2 of 2 same as the base');
  });

  it('skips Improve changes that are not refactorings unless every one is listed', async () => {
    const { root, head } = await pullRequest(upper, { 'upper.sh': 'cat "$1"\n' });
    const { code, out, events } = await verify(root, head, optedIn, 'tolva/improve/unused-file');
    expect(code).toBe(0);
    expect(payloadsOf(events, 'differential/result')).toEqual([]);
    expect(out).toContain(
      'Skipped: differential checks run for improve (complexity, duplicates, metrics, bench rules) and dependency (major updates) changes; add `improve` to `verify.runtime.differential.origins` to run them for every improve change',
    );
  });

  it('notes inputs that match no file', async () => {
    const none = config(
      "      - name: none\n        run: cat {input}\n        inputs: 'missing/*'\n        compare: stdout\n",
    );
    const { root, head } = await pullRequest(none, { 'other.txt': '' });
    expect((await verify(root, head, optedIn, refactor)).out).toContain(
      '- `none`: no file on the base branch matches `missing/*`',
    );
  });

  it('skips without the owner opting in', async () => {
    const skipped = await pullRequest(upper, { 'upper.sh': 'cat "$1"\n' });
    const { code, out } = await verify(skipped.root, skipped.head, '');
    expect(code).toBe(0);
    expect(out).toContain('<b>Differential checks</b> · skipped');
  });
});
