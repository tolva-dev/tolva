import type { Producer, ToolRequirement, ToolSource } from '@tolva/core';
import { noFacts } from '@tolva/core/testing';
import { describe, expect, it } from 'vitest';
import { memoryFs } from '../../../runtime/cli/io.fixtures.ts';
import type { RecordedRun } from '../../../runtime/measure/recording.ts';
import { moduleProducerRecord, runProducer } from './produce.ts';

const toy: ToolRequirement = { name: 'toy', version: '1.2.0', launcher: 'binary', run: ['{root}'] };
const producer = (run?: Producer['run']): Producer => ({
  id: 'toy',
  summary: '',
  side: 'tolva',
  artifact: { name: 'tolva-toy', format: 'json' },
  tools: [toy],
  ...(run && { run }),
});
const tools = (missing?: string): ToolSource => ({
  missing: async () => missing,
  run: async () => ({ stdout: '', stderr: '', exitCode: 0 }) as never,
});
const record = { id: 'toy', side: 'tolva', artifact: 'tolva-toy', version: '1.2.0' };
const context = (source: ToolSource) => ({
  fs: memoryFs({}),
  facts: noFacts,
  ecosystems: [],
  tools: source,
});

describe('runProducer', () => {
  it('keeps the files a producer wrote', async () => {
    const files = new Map([['toy.json', '{}']]);
    const produced = await runProducer(
      producer(async () => files),
      context(tools()),
    );
    expect(produced).toMatchObject({ record: { ...record, status: 'ran' }, files });
  });

  it.each([
    [
      'its tool is missing',
      producer(async () => new Map()),
      tools('toy is not installed'),
      'toy is not installed',
    ],
    ['it throws', producer(() => Promise.reject(new Error('bad report'))), tools(), 'bad report'],
    ['it rejects with text', producer(() => Promise.reject('exit 3')), tools(), 'exit 3'],
  ])('skips a producer when %s', async (_case, each, source, reason) => {
    expect(await runProducer(each, context(source))).toEqual({
      record: { ...record, durationMs: 0, status: 'skipped', reason },
    });
  });
});

describe('moduleProducerRecord', () => {
  const run = (durationMs: number): RecordedRun => ({ tool: toy, output: {} as never, durationMs });

  it('sums the runs the modules made of its tools', async () => {
    expect(await moduleProducerRecord(producer(), [run(10.4), run(5.3)], tools())).toEqual({
      ...record,
      durationMs: 16,
      status: 'ran',
    });
  });

  it.each([
    ['its tool is missing', 'toy is not installed', 'toy is not installed'],
    ['no module ran it', undefined, 'no module ran it here'],
  ])('skips a producer when %s', async (_case, missing, reason) => {
    expect(await moduleProducerRecord(producer(), [], tools(missing))).toEqual({
      ...record,
      durationMs: 0,
      status: 'skipped',
      reason,
    });
  });
});
