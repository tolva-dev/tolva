import {
  producerOfTool,
  producerVersion,
  type Producer,
  type ProducerContext,
  type ProducerRecord,
  type ToolSource,
} from '@tolva/core';
import type { RecordedRun } from '../../../runtime/measure/recording.ts';

/** What a plugin's tolva-side producer with a `run` wrote, or why it did not run. */
export interface Produced {
  record: ProducerRecord;
  files?: ReadonlyMap<string, string>;
}

/** Runs a tolva-side producer that has its own `run`; a missing tool or a failure skips it. */
export async function runProducer(producer: Producer, context: ProducerContext): Promise<Produced> {
  const reason = await missingTool(producer, context.tools);
  if (reason) return { record: skipped(producer, reason) };
  const started = performance.now();
  try {
    const files = (await producer.run?.(context)) ?? new Map();
    return { record: ran(producer, performance.now() - started), files };
  } catch (error) {
    return { record: skipped(producer, error instanceof Error ? error.message : String(error)) };
  }
}

/** A tolva-side producer whose tools ran as the modules called them: from the recorded runs. */
export async function moduleProducerRecord(
  producer: Producer,
  runs: readonly RecordedRun[],
  tools: ToolSource,
): Promise<ProducerRecord> {
  const own = runs.filter((run) => producerOfTool(run.tool) === producer.id);
  if (own.length > 0)
    return ran(
      producer,
      own.reduce((sum, run) => sum + run.durationMs, 0),
    );
  return skipped(producer, (await missingTool(producer, tools)) ?? 'no module ran it here');
}

async function missingTool(producer: Producer, tools: ToolSource): Promise<string | undefined> {
  const reasons = await Promise.all((producer.tools ?? []).map((tool) => tools.missing(tool)));
  return reasons.find((reason) => reason !== undefined);
}

export function ran(producer: Producer, durationMs: number): ProducerRecord {
  return { ...base(producer), durationMs: Math.round(durationMs), status: 'ran' };
}

export function skipped(producer: Producer, reason: string): ProducerRecord {
  return { ...base(producer), durationMs: 0, status: 'skipped', reason };
}

function base(producer: Producer) {
  const version = producerVersion(producer);
  return {
    id: producer.id,
    side: producer.side,
    artifact: producer.artifact.name,
    ...(version && { version }),
  };
}
