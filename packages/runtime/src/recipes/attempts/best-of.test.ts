import { describe, expect, it } from 'vitest';
import type { StepRun } from '../run.ts';
import { executeOf, recorder, resultOf, runOf, scope, step } from './attempts.fixtures.ts';
import { bestOf } from './best-of.ts';

const measures = [
  { newSignals: 1, diffLines: 5 },
  { newSignals: 0, diffLines: 40 },
  { newSignals: 0, diffLines: 12 },
];
const measure = async (_run: StepRun, index: number) =>
  measures[index] ?? { newSignals: 0, diffLines: 0 };

describe('bestOf', () => {
  it('runs every attempt and keeps the best in code, recording each', async () => {
    const runs = [runOf('passed'), runOf('passed', 1, 'codex'), runOf('passed'), runOf('failed')];
    const { execute, asked } = executeOf(runs);
    const { events, record } = recorder();
    const run = await bestOf({ attempts: 4, scope, record, measure })(step, execute);
    expect(asked).toEqual([0, 1, 2, 3]);
    expect(run).toMatchObject({ attempt: 2 });
    expect(resultOf(events)).toMatchObject({
      strategy: 'best-of',
      chosen: 2,
      attempts: [
        { index: 0, newSignals: 1, diffLines: 5 },
        { index: 1, agent: 'codex', newSignals: 0, diffLines: 40 },
        { index: 2, newSignals: 0, diffLines: 12 },
        { index: 3, status: 'failed' },
      ],
    });
  });

  it('never measures a failing attempt and keeps a passing one over it', async () => {
    const { execute } = executeOf([runOf('failed'), runOf('passed'), runOf('passed')]);
    const { measured, track } = tracked();
    const run = await bestOf({ attempts: 3, scope, record: () => 0, measure: track })(
      step,
      execute,
    );
    expect(measured).toEqual([1, 2]);
    expect(run.attempt).toBe(2);
  });

  it('keeps a lone passing attempt without measuring it', async () => {
    const { execute } = executeOf([runOf('failed'), runOf('passed')]);
    const { measured, track } = tracked();
    const { events, record } = recorder();
    const run = await bestOf({ attempts: 2, scope, record, measure: track })(step, execute);
    expect(measured).toEqual([]);
    expect(run.attempt).toBe(1);
    expect(resultOf(events)?.attempts[1]).not.toHaveProperty('newSignals');
  });

  it('records signals that could not be measured as missing and keeps a measured attempt', async () => {
    const { execute } = executeOf([runOf('passed'), runOf('passed')]);
    const { events, record } = recorder();
    const unknown = async (_run: StepRun, index: number) =>
      index === 0 ? { newSignals: undefined, diffLines: 1 } : { newSignals: 2, diffLines: 30 };
    const run = await bestOf({ attempts: 2, scope, record, measure: unknown })(step, execute);
    expect(run.attempt).toBe(1);
    const [first, second] = resultOf(events)?.attempts ?? [];
    expect(first).toMatchObject({ diffLines: 1 });
    expect(first).not.toHaveProperty('newSignals');
    expect(second).toMatchObject({ newSignals: 2, diffLines: 30 });
  });

  it('runs one attempt when the budget has no room for more', async () => {
    const { execute, asked } = executeOf([runOf('passed'), runOf('passed')]);
    const { events, record } = recorder();
    const budget = () => 'over budget';
    const run = await bestOf({ attempts: 3, scope, record, measure, budget })(step, execute);
    expect(asked).toEqual([0]);
    expect(run.attempt).toBe(0);
    expect(resultOf(events)).toMatchObject({ chosen: 0, skipped: { attempts: 2 } });
  });
});

function tracked() {
  const measured: number[] = [];
  const track = async (run: StepRun, index: number) => {
    measured.push(index);
    return measure(run, index);
  };
  return { measured, track };
}
