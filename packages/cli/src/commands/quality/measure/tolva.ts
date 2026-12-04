import { moduleProducers, type Module, type Producer, type ProducerInput } from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { recordingTools, type RecordedRun } from '../../../runtime/measure/recording.ts';
import { toolSource } from '../../../runtime/tools/local.ts';
import { measure } from '../check/measure.ts';
import type { Collected } from './collect.ts';
import { moduleProducerRecord, runProducer } from './produce.ts';
import type { MeasuredRevision } from './revision.ts';

export interface TolvaInput {
  input: ProducerInput;
  revision: MeasuredRevision;
  producers: readonly Producer[];
  modules: readonly Module[];
  collected: readonly Collected[];
}

/**
 * Runs the tolva-side producers through one recording tool runner: the registered ones with a
 * `run` first, then the check modules, whose tool calls are the other producers' runs.
 */
export async function produceTolva(context: CommandContext, given: TolvaInput) {
  const recorder = recordingTools(toolSource(context, context.cwd, given.revision.rev));
  const producers = tolvaProducers(context, given);
  const runnable = producers.filter((producer) => producer.run);
  const tools = recorder.tools;
  const produced = await Promise.all(
    runnable.map((producer) => runProducer(producer, { ...given.input, tools })),
  );
  await measure(given.revision.fs, {
    ...{ modules: [...given.modules], context, history: new Map(), weights: {}, tools },
    artifacts: { get: async (name) => artifactOf(given.collected, name) },
  });
  const runs: RecordedRun[] = recorder.runs();
  const others = producers.filter((producer) => !producer.run);
  const records = await Promise.all(others.map((each) => moduleProducerRecord(each, runs, tools)));
  return { produced, runs, records: [...produced.map((each) => each.record), ...records] };
}

/** Registered tolva-side producers, then one per tool the modules run that none of them claims. */
function tolvaProducers(context: CommandContext, given: TolvaInput): Producer[] {
  const own = given.producers.filter((producer) => producer.side === 'tolva');
  const config = (context.config.repo?.modules ?? {}) as Record<string, unknown>;
  const { facts, ecosystems } = given.input;
  const here = (module: Module) => ({ facts, ecosystems, config: config[module.id] });
  const ids = new Set(own.map((producer) => producer.id));
  const derived = moduleProducers(given.modules, here).filter((each) => !ids.has(each.id));
  return [...own, ...derived];
}

function artifactOf(collected: readonly Collected[], name: string) {
  return collected.find((each) => each.producer.artifact.name === name)?.files;
}
