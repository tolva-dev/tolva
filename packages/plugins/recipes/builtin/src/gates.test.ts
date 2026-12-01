import type { StepContext, StepRecord, TestRun } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import { differential, redGreen } from './gates.ts';

const pass: TestRun = { ran: true, ok: true, output: '' };
const fail: TestRun = { ran: true, ok: false, output: '' };
const none: TestRun = { ran: false, ok: true, output: '' };

const reproduced: StepRecord = {
  step: 'reproduce',
  status: 'passed',
  evidence: [{ kind: 'failing-test', detail: 'd', paths: ['a.test.ts'] }],
};

function contextOf(base: TestRun, head: TestRun, extra: Partial<StepContext> = {}) {
  const overlays: (readonly string[] | undefined)[] = [];
  const context: StepContext = {
    steps: [reproduced],
    changed: async () => ['src/a.ts'],
    isTest: (path) => path.endsWith('.test.ts'),
    tests: async (at, overlay) => {
      overlays.push(overlay);
      return at === 'base' ? base : head;
    },
    ...extra,
  };
  return { context, overlays };
}

describe('redGreen', () => {
  it.each([
    ['red on the base and green on the head', fail, pass, 'passed', undefined],
    ['green on the base', pass, pass, 'failed', 'passes on the base'],
    ['red on the head', fail, fail, 'failed', 'the tests fail on the head'],
    ['no test command', none, none, 'failed', 'no test command'],
  ])('judges %s', async (_name, base, head, status, detail) => {
    const result = await redGreen('reproduce').run(contextOf(base, head).context);
    expect(result.status).toBe(status);
    if (detail) expect(result.detail).toContain(detail);
  });

  it('runs the base with the reproduction copied over it and keeps it as evidence', async () => {
    const { context, overlays } = contextOf(fail, pass);
    const result = await redGreen('reproduce').run(context);
    expect(overlays[0]).toEqual(['a.test.ts']);
    expect(result.evidence).toEqual([
      expect.objectContaining({ kind: 'red-green', paths: ['a.test.ts'] }),
    ]);
  });

  it('fails without a failing test from the reproduction', async () => {
    const { context } = contextOf(fail, pass, { steps: [] });
    expect(await redGreen('reproduce').run(context)).toMatchObject({ status: 'failed' });
  });

  it('runs only once the reproduction passed', () => {
    expect(redGreen('reproduce').when).toEqual([{ step: 'reproduce', status: ['passed'] }]);
  });
});

describe('differential', () => {
  it.each([
    ['the same passing tests', pass, pass, 'passed', undefined],
    ['a failing head', pass, fail, 'failed', 'fail on the head'],
    ['a failing base', fail, fail, 'failed', 'fail on the base'],
    ['no test command', none, none, 'failed', 'no test command'],
  ])('judges %s', async (_name, base, head, status, detail) => {
    const result = await differential().run(contextOf(base, head).context);
    expect(result.status).toBe(status);
    if (detail) expect(result.detail).toContain(detail);
  });

  it('fails a refactor that changes tests', async () => {
    const { context } = contextOf(pass, pass, { changed: async () => ['a.test.ts'] });
    expect(await differential().run(context)).toMatchObject({
      status: 'failed',
      detail: 'the refactor changes tests (a.test.ts)',
    });
  });
});
