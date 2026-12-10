import { describe, expect, it } from 'vitest';
import { optedIn, payloadsOf, pullRequest, verify } from './runtime.fixtures.ts';

const improve = 'tolva/improve/unused-file';

const smokeConfig = (checks: string) => ({
  '.tolva/config.yml': `verify:\n  runtime:\n    smoke:\n${checks}`,
});
const check = (name: string, run: string, extra = '') =>
  `      - name: ${name}\n        run: ${run}\n${extra}`;
const greeting = {
  'greeting.txt': 'hello\n',
  ...smokeConfig(check('greeting', 'cat greeting.txt', '        expect: { stdout: hello }\n')),
};

describe('stage:verify smoke checks', () => {
  it('blocks a head that breaks a smoke check of the base branch', async () => {
    const { root, head } = await pullRequest(greeting, {
      'greeting.txt': 'bye\n',
      ...smokeConfig(check('greeting', 'true')),
    });
    const { code, out } = await verify(root, head, optedIn, improve);
    expect(code).toBe(1);
    expect(out).toContain(
      'Smoke check `greeting` fails (`cat greeting.txt` stdout does not contain "hello")',
    );
    expect(out).toContain('<b>Smoke checks</b> · 1 broken by the change, 0 of 1 pass on the head');
    expect(out).toContain(
      '| greeting | `cat greeting.txt` | fail: stdout does not contain "hello" |',
    );
  });

  it('only informs about a smoke check the base already failed', async () => {
    const { root, head } = await pullRequest(smokeConfig(check('start', 'test -f app')), {
      'other.txt': '',
    });
    const { code, out, events } = await verify(root, head, optedIn, improve);
    expect(code).toBe(0);
    expect(payloadsOf(events, 'smoke/result')).toEqual(
      ['head', 'base'].map((side) => ({
        ...{ name: 'start', side, result: 'fail' },
        reason: 'exited with 1, expected 0',
      })),
    );
    expect(out).toContain('Smoke check `start` fails, as on the base');
    expect(out).toContain('| fail: exited with 1, expected 0 | fail: exited with 1, expected 0 |');
  });

  it('stops what a check started in the background, and a check that outlives its timeout', async () => {
    const { root, head } = await pullRequest(
      smokeConfig(
        check('serve', '"sleep 30 & echo up"', '        expect: { stdout: up }\n') +
          check('hang', '"sleep 30 & sleep 30"', '        timeoutSeconds: 1\n'),
      ),
      { 'other.txt': '' },
    );
    const started = Date.now();
    const { out } = await verify(root, head, optedIn, improve);
    expect(Date.now() - started).toBeLessThan(20_000);
    expect(out).toContain('| serve | `sleep 30 & echo up` | pass | — |');
    expect(out).toContain('| hang | `sleep 30 & sleep 30` | fail: timed out after 1s |');
  }, 20_000);

  it('skips the smoke checks on this machine without the owner opting in', async () => {
    const { root, head } = await pullRequest(greeting, { 'greeting.txt': 'bye\n' });
    const { code, out } = await verify(root, head, '');
    expect(code).toBe(0);
    expect(out).toContain('<b>Smoke checks</b> · skipped');
  });
});
