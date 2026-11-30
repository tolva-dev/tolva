import { describe, expect, it } from 'vitest';
import { smokeFindings, type SmokeResult } from './smoke-findings.ts';
import { effectOf } from './verdicts.ts';

const pass = { status: 'pass' } as const;
const fail = { status: 'fail', reason: 'exited with 1, expected 0' } as const;
const check = (overrides: Partial<SmokeResult>): SmokeResult => ({
  name: 'cli help',
  run: 'node bin/cli.js --help',
  head: pass,
  ...overrides,
});
const context = { origin: 'human', areas: [] };
const effects = (checks: SmokeResult[]) =>
  smokeFindings({ status: 'ran', checks }).map((finding) => effectOf(finding, [], context));

describe('smokeFindings', () => {
  it.each([
    ['a check passing on the head', [check({})], []],
    ['a check the change broke', [check({ head: fail, base: pass })], ['block']],
    ['a check the base already failed', [check({ head: fail, base: fail })], ['inform']],
  ])('reports %s', (_, checks, expected) => {
    expect(effects(checks)).toEqual(expected);
  });

  it('names the check, its command, and whether the base failed it too', () => {
    const [broken, failing] = smokeFindings({
      status: 'ran',
      checks: [check({ head: fail, base: pass }), check({ name: 'start', head: fail, base: fail })],
    });
    expect(broken).toMatchObject({
      kind: 'runtime/smoke-failed',
      severity: 'high',
      subject: 'cli help',
      evidence: { path: '.tolva/config.yml' },
      message: 'Smoke check `cli help` fails (`node bin/cli.js --help` exited with 1, expected 0)',
    });
    expect(failing).toMatchObject({ severity: 'low', subject: 'start' });
    expect(failing?.message).toContain('fails, as on the base');
  });

  it('reports nothing when the smoke checks were skipped or not declared', () => {
    expect(smokeFindings({ status: 'skipped', reason: 'r', checks: [] })).toEqual([]);
    expect(smokeFindings(undefined)).toEqual([]);
  });
});
