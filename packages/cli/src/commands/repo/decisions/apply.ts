import { writeEffect, type Effect } from '@tolva/core';
import { throwFailure, type Writer, type Written } from '../../../runtime/writer/writer.ts';
import type { DecisionResult, DecisionStep } from './steps.ts';

export interface AppliedDecisions {
  decisions: DecisionResult[];
  effects: Effect[];
}

/** Hands each step's writes to the writer as one batch and reports the steps without them. */
export async function applyDecisionSteps(
  writer: Writer,
  steps: readonly DecisionStep[],
): Promise<AppliedDecisions> {
  const applied = await steps.reduce<Promise<{ step: DecisionStep; records: Written[] }[]>>(
    async (pending, step) => [...(await pending), { step, records: await written(writer, step) }],
    Promise.resolve([]),
  );
  const records = applied.flatMap((each) => each.records);
  throwFailure(records);
  return {
    decisions: applied.map(({ step, records: made }) => resultOf(step, made)),
    effects: records.map(writeEffect),
  };
}

/** A step as a result, without its writes, with the number of the issue a create opened. */
function resultOf(step: DecisionStep, records: readonly Written[]): DecisionResult {
  const created = records.find((record) => record.number !== undefined)?.number;
  const result = Object.fromEntries(Object.entries(step).filter(([key]) => key !== 'writes'));
  return {
    ...(result as unknown as DecisionResult),
    ...(created !== undefined && { number: created }),
  };
}

async function written(writer: Writer, step: DecisionStep): Promise<Written[]> {
  return step.writes.length === 0 ? [] : writer.write(step.writes);
}
