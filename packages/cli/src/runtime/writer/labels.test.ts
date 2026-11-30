import type { Write, WriteOf } from '@tolva/core';
import { describe, expect, it, vi } from 'vitest';
import { fakeForge, pullDetails } from '../forge/forge.fixtures.ts';
import { eventRecorder } from '../history/events.ts';
import { createWriter } from './writer.ts';

const head = 'h'.repeat(40);
const subject = { kind: 'pull' as const, number: 5 };
const source = { command: 'stage:land', action: 'label' };

function label(payload: WriteOf<'label'>['payload'], labels: string[]): Write {
  return { kind: 'label', subject, payload, expected: { labels }, as: 'tolva', source };
}

function setup(labels: string[]) {
  const calls: string[] = [];
  const forge = fakeForge({
    pullRequest: vi.fn(async () => pullDetails({ headSha: head, labels })),
    addLabels: vi.fn(async (_n: number, added: string[]) => void calls.push(`add ${added}`)),
    removeLabel: vi.fn(async (_n: number, removed: string) => void calls.push(`remove ${removed}`)),
  });
  const events = eventRecorder(() => undefined);
  const push = vi.fn(async () => ({ pushed: true as const }));
  const writer = createWriter({ forges: { tolva: forge }, dryRun: false, events, push });
  return { forge, writer, calls };
}

describe('label writes', () => {
  it('removes the old progress label before adding the new one', async () => {
    const { writer, calls } = setup(['tolva:queued']);
    const swap = label({ add: ['tolva:updating'], remove: ['tolva:queued'] }, ['tolva:queued']);
    expect(await writer.write([swap])).toMatchObject([{ outcome: 'applied' }]);
    expect(calls).toEqual(['remove tolva:queued', 'add tolva:updating']);
  });

  it('creates the labels tolva defines before adding them', async () => {
    const { writer, forge } = setup([]);
    await writer.write([label({ add: ['tolva:merging', 'bug'], remove: [] }, [])]);
    expect(forge.ensureLabels).toHaveBeenCalledWith([
      expect.objectContaining({ name: 'tolva:merging', color: expect.any(String) }),
    ]);
  });

  it('creates nothing for labels it does not define', async () => {
    const { writer, forge } = setup([]);
    await writer.write([label({ add: ['bug'], remove: [] }, [])]);
    expect(forge.ensureLabels).not.toHaveBeenCalled();
  });

  it('lets later writes of a batch see the labels an earlier one set', async () => {
    const { writer, calls, forge } = setup(['tolva:queued']);
    const set = label({ add: ['tolva:merging'], remove: ['tolva:queued'] }, ['tolva:queued']);
    const clear = label({ add: [], remove: ['tolva:merging'] }, ['tolva:merging']);
    expect(await writer.write([set, clear])).toMatchObject([
      { outcome: 'applied' },
      { outcome: 'applied' },
    ]);
    expect(calls).toEqual(['remove tolva:queued', 'add tolva:merging', 'remove tolva:merging']);
    expect(forge.pullRequest).toHaveBeenCalledTimes(1);
  });

  it('drops a label write whose labels moved', async () => {
    const { writer, calls } = setup(['tolva:updating']);
    const swap = label({ add: ['tolva:merging'], remove: ['tolva:queued'] }, ['tolva:queued']);
    expect(await writer.write([swap])).toMatchObject([
      { outcome: 'stale', reason: 'labels changed' },
    ]);
    expect(calls).toEqual([]);
  });
});
