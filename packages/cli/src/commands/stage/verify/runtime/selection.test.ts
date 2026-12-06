import { describe, expect, it } from 'vitest';
import { optedIn, payloadsOf, pullRequest, verify } from './runtime.fixtures.ts';

const improve = 'tolva/improve/unused-file';
const claimed = {
  'greeting.txt': 'hello\n',
  '.tolva/features/greet.md':
    '---\nid: greet\nstatus: invariant\n---\n\n# Greet\n\n## Claims\n\n- Prints hello.\n',
  '.tolva/features/greet.cases.yml': '- claim: Prints hello.\n  run: cat greeting.txt\n',
};
const runtime = (body: string) => ({ '.tolva/config.yml': `verify:\n  runtime:\n${body}` });
const start = '- { name: start, run: test -f app }\n';
const smoke = (origins?: string) =>
  origins
    ? `    smoke:\n      origins: [${origins}]\n      checks:\n        ${start}`
    : `    smoke:\n      ${start}`;
const both = (setup: string) =>
  runtime(
    `    setup: ${setup}\n    smoke:\n      - { name: start, run: 'true' }\n` +
      '    differential:\n      origins: [improve]\n      checks:\n' +
      '        - { name: hello, run: echo hi, compare: stdout }\n',
  );

describe('stage:verify runtime selection', () => {
  it('runs claim cases on every change, and skips smoke checks for people unless listed', async () => {
    const unlisted = await pullRequest({ ...claimed, ...runtime(smoke()) }, { 'other.txt': '' });
    const skipped = await verify(unlisted.root, unlisted.head);
    expect(payloadsOf(skipped.events, 'claim/result')).toHaveLength(1);
    expect(payloadsOf(skipped.events, 'smoke/result')).toEqual([]);
    expect(skipped.out).toContain(
      'Skipped: smoke checks run for improve (unused rules) and dependency changes; add `human` to `verify.runtime.smoke.origins` to run them here',
    );
  });

  it('runs smoke checks for people when listed', async () => {
    const listed = await pullRequest(runtime(smoke('human')), { 'o.txt': '' });
    const ran = await verify(listed.root, listed.head);
    expect(payloadsOf(ran.events, 'smoke/result')).toHaveLength(2);
  });

  it('skips smoke checks for improve changes that do not remove unused code', async () => {
    const { root, head } = await pullRequest(runtime(smoke()), { 'o.txt': '' });
    const refactor = await verify(root, head, optedIn, 'tolva/improve/complexity-function');
    expect(payloadsOf(refactor.events, 'smoke/result')).toEqual([]);
    expect(refactor.out).toContain(
      'Skipped: smoke checks run for improve (unused rules) and dependency changes; add `improve` to `verify.runtime.smoke.origins` to run them for every improve change',
    );
  });

  it('runs smoke checks for every improve change when improve is listed', async () => {
    const { root, head } = await pullRequest(runtime(smoke('improve')), { 'o.txt': '' });
    const ran = await verify(root, head, optedIn, 'tolva/improve/complexity-function');
    expect(payloadsOf(ran.events, 'smoke/result')).toHaveLength(2);
  });

  it('reports a setup that fails on the head only as broken checks', async () => {
    const { root, head } = await pullRequest(both('test ! -f broken'), { broken: '' });
    const { code, out, events } = await verify(root, head, optedIn, improve);
    const reason = 'on the head only, setup `test ! -f broken` exited with 1';
    expect(code).toBe(1);
    expect(out).toContain(`Smoke check \`start\` fails (\`true\` ${reason})`);
    expect(out).toContain(`Differential check \`hello\` differs from the base (${reason})`);
    expect(payloadsOf(events, 'smoke/result')).toEqual([
      { name: 'start', side: 'head', result: 'fail', reason },
    ]);
    expect(payloadsOf(events, 'differential/result')).toEqual([
      { name: 'hello', result: 'changed', reason },
    ]);
  });

  it('skips the checks and records errors when the setup fails on both sides', async () => {
    const { root, head } = await pullRequest(both('test -f missing'), { 'other.txt': '' });
    const { code, out, events } = await verify(root, head, optedIn, improve);
    const reason = 'on the head, setup `test -f missing` exited with 1';
    expect(code).toBe(0);
    expect(out).toContain(`<b>Smoke checks</b> · skipped`);
    expect(payloadsOf(events, 'differential/result')).toEqual([
      { name: 'hello', result: 'error', reason },
    ]);
    expect(payloadsOf(events, 'smoke/result')).toEqual([
      { name: 'start', side: 'head', result: 'error', reason },
    ]);
  });
});
