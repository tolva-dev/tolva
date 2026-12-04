import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import {
  decisionFingerprint,
  fingerprintMarker,
  type DecisionComment,
  type RunEvent,
} from '@tolva/core';
import type { IssueDetails } from '@tolva/forge';
import { describe, expect, it, vi } from 'vitest';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { fakeForge, pullDetails } from '../../../runtime/forge/forge.fixtures.ts';
import { openRunLog } from '../../../runtime/history/run-log.ts';
import { openDecisionsCommand } from './index.ts';
import { temporaryDirectory } from '../../../runtime/temporary.fixtures.ts';

const head = 'h'.repeat(40);
const ideaBody = `Idea\n\n${fingerprintMarker(
  decisionFingerprint({ topic: 'idea', subject: { kind: 'issue', number: 9 } }),
)}`;

describe('operate:decisions', () => {
  it('lists asked decisions the forge still asks, with the verbs of their topic', async () => {
    const forge = fakeForge({
      issue: vi.fn(async (number: number) => issueOf(number)),
      pullRequest: vi.fn(async () => pullDetails({ headSha: head })),
      commitDate: vi.fn(async () => '2026-11-30T09:00:00Z'),
      issueComments: vi.fn(async (): Promise<DecisionComment[]> => []),
      canWrite: vi.fn(async () => true),
    });
    const events = [
      asked('verdict', 'pull/5', head),
      asked('idea', 'issue/9', null),
      asked('verdict', 'pull/6', 'old'),
      asked('verdict', 'pull/7', head),
    ];
    const { code, envelope } = await decisions(events, async () => forge);
    expect(code).toBe(0);
    expect(envelope.result.decisions).toMatchObject([
      {
        repo: 'o/r',
        number: 9,
        topic: 'idea',
        live: 'open',
        choices: verbs('discuss', 'park', 'drop'),
      },
      {
        ...{ repo: 'o/r', number: 5, topic: 'verdict', live: 'open' },
        choices: [
          { verb: 'accept', argument: true },
          { verb: 'reject', argument: false },
        ],
      },
    ]);
  });

  it('keeps a decision it could not check, marked unchecked', async () => {
    const refuse = async () => Promise.reject(new Error('offline'));
    const { envelope } = await decisions([asked('idea', 'issue/9', null)], refuse);
    expect(envelope.result.decisions).toMatchObject([
      { number: 9, live: 'unchecked', note: 'offline', choices: verbs('discuss', 'park', 'drop') },
    ]);
  });

  it('marks a decision unchecked when reading its subject fails', async () => {
    const forge = fakeForge({
      issue: vi.fn(async () => Promise.reject(new Error('rate limited'))),
    });
    const { envelope } = await decisions([asked('idea', 'issue/9', null)], async () => forge);
    expect(envelope.result.decisions).toMatchObject([
      { number: 9, live: 'unchecked', note: 'rate limited' },
    ]);
  });

  it('offers the asked options of a topic no plugin registers here', async () => {
    const refuse = async () => Promise.reject(new Error('offline'));
    const event = asked('train:release', 'issue/4', null, ['ship', 'skip']);
    const { envelope } = await decisions([event], refuse);
    expect(envelope.result.decisions).toMatchObject([
      {
        live: 'unchecked',
        choices: [
          { verb: 'ship', argument: false },
          { verb: 'skip', argument: false },
        ],
      },
    ]);
  });
});

function verbs(...names: string[]) {
  return names.map((verb) => ({ verb }));
}

function issueOf(number: number): IssueDetails {
  const base = { number, url: 'u', title: 't', labels: [], state: 'open' as const };
  if (number === 9) return { ...base, body: ideaBody, pull: false };
  return { ...base, body: '', pull: true, state: number === 7 ? 'closed' : 'open' };
}

let sequence = 0;

function asked(
  topic: string,
  where: string,
  version: string | null,
  options: string[] = [],
): RunEvent {
  sequence += 1;
  const at = `2026-11-30T09:00:0${sequence % 10}.000Z`;
  const [kind, number] = where.split('/');
  return {
    ...{ id: `e${sequence}`, run: 'r', v: 1, at, repo: 'o/r', version, kind: 'decision/asked' },
    subject: { kind: kind as 'pull' | 'issue', number: Number(number) },
    payload: {
      ...{ id: `${topic}-${where}`, topic, about: where, question: `${topic}?`, where },
      ...{ options, default: { verb: 'wait' } },
    },
  };
}

async function decisions(events: RunEvent[], viewFor: Parameters<typeof openDecisionsCommand>[1]) {
  const cache = await temporaryDirectory('tolva-decisions-');
  await mkdir(join(cache, 'tolva', 'clones', 'o', 'r', '.git'), { recursive: true });
  const log = openRunLog(':memory:');
  events.forEach((event) => log.append(event));
  const command = openDecisionsCommand(() => ({ ...log, close: () => undefined }), viewFor);
  const io = fakeIo({}, { env: { XDG_CACHE_HOME: cache } });
  const code = await run(['operate:decisions', '--json'], [command], io);
  return { code, envelope: JSON.parse(io.out.join('\n')) };
}
