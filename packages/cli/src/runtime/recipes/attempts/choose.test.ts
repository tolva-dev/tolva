import { describe, expect, it } from 'vitest';
import type { AttemptStrategy } from '../settings.ts';
import { executeOf, runOf, scope, step } from './attempts.fixtures.ts';
import { editAttempt } from './choose.ts';

const measure = async () => ({ newSignals: 0, diffLines: 0 });

describe('editAttempt', () => {
  it.each<[string, AttemptStrategy | undefined, number[]]>([
    ['none runs once', undefined, [-1]],
    ['a panel on an edit runs once', { strategy: 'panel', members: [] }, [-1]],
    ['retry: N is N more tries', { strategy: 'retry', times: 2 }, [0, 1, 2]],
    ['bestOf: N is N attempts', { strategy: 'bestOf', n: 2 }, [0, 1]],
  ])('%s', async (_, strategy, expected) => {
    const { execute, asked } = executeOf([runOf('failed'), runOf('failed'), runOf('failed')]);
    await editAttempt(strategy, { scope, record: () => 0, measure })(step, execute);
    expect(asked).toEqual(expected);
  });
});
