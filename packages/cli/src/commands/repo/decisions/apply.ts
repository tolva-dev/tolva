import { markOwn, outboundText, type Effect } from '@tolva/core';
import type { Forge } from '@tolva/forge';
import type { DecisionResult, DecisionStep, DecisionWrite } from './steps.ts';

/** Performs each step's writes in order and reports the steps without them. */
export async function applyDecisionSteps(
  forge: Forge,
  steps: readonly DecisionStep[],
): Promise<DecisionResult[]> {
  return steps.reduce<Promise<DecisionResult[]>>(
    async (pending, step) => [...(await pending), await applyStep(forge, step)],
    Promise.resolve([]),
  );
}

/** A step as a result, without its writes. */
export function resultOf(step: DecisionStep): DecisionResult {
  return Object.fromEntries(
    Object.entries(step).filter(([key]) => key !== 'writes'),
  ) as unknown as DecisionResult;
}

/** One effect per write, for the envelope. */
export function effectsOf(steps: readonly DecisionStep[], applied: boolean): Effect[] {
  return steps.flatMap((step) =>
    step.writes.map((write) => ({
      kind: effectKinds[write.kind],
      target: 'number' in write ? `#${write.number}` : step.id,
      applied,
      ref: step.id,
    })),
  );
}

const effectKinds: Record<DecisionWrite['kind'], string> = {
  create: 'open-issue',
  update: 'edit-issue',
  comment: 'comment',
  label: 'label',
  close: 'close-issue',
};

async function applyStep(forge: Forge, step: DecisionStep): Promise<DecisionResult> {
  const numbers = await step.writes.reduce<Promise<(number | undefined)[]>>(
    async (pending, write) => [...(await pending), await perform(forge, write)],
    Promise.resolve([]),
  );
  const created = numbers.find((number) => number !== undefined);
  return resultOf(created === undefined ? step : { ...step, number: created });
}

async function perform(forge: Forge, write: DecisionWrite): Promise<number | undefined> {
  if (write.kind === 'create') return (await forge.createIssue(write.input)).number;
  if (write.kind === 'update' && write.fields) await forge.updateIssue(write.number, write.fields);
  if (write.kind === 'comment')
    await forge.comment(write.number, markOwn(outboundText(write.body, commentLimit)));
  if (write.kind === 'label') await forge.addLabels(write.number, write.labels);
  if (write.kind === 'close') await forge.updateIssue(write.number, { state: 'closed' });
  return undefined;
}

const commentLimit = 60_000;
