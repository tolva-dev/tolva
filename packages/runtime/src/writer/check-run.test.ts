import type { Annotation, RunEvent, WriteOf } from '@tolva/core';
import type { Forge, Identity } from '@tolva/forge';
import { describe, expect, it, vi } from 'vitest';
import { fakeForge, fakeSite, pullDetails } from '../forge/forge.fixtures.ts';
import { eventRecorder } from '../history/events.ts';
import { createWriter } from './writer.ts';

const head = 'h'.repeat(40);
const own = '<!-- tolva:own -->';
const bot = { name: 'tolva-bot[bot]', email: 'b@example.com' };
const app: Identity = { kind: 'app', slug: 'tolva-bot', installationId: 7, bot };
const user: Identity = { kind: 'user', source: 'GH_TOKEN' };
const finding: Annotation = { path: 'a.ts', line: 3, severity: 'high', message: 'leak @x' };

function checkRun(annotations: Annotation[] = [finding]): WriteOf<'check-run'> {
  const payload = {
    ...{ sha: head, name: 'tolva/verify', conclusion: 'pending' as const },
    ...{ title: 'tolva: needs a decision', summary: 'report', annotations },
  };
  const subject = { kind: 'pull' as const, number: 5 };
  return { kind: 'check-run', subject, payload, expected: { head }, as: 'tolva', source };
}

const source = { command: 'stage:verify' };
type CheckRun = NonNullable<Forge['setCheckRun']>;

function writeAs(forge: Forge, dryRun = false) {
  const events: RunEvent[] = [];
  const push = vi.fn(async () => ({ pushed: true as const }));
  const recorder = eventRecorder((event) => events.push(event));
  return {
    writer: createWriter({ forges: { tolva: forge }, dryRun, events: recorder, push }),
    events,
  };
}

function appForge() {
  const setCheckRun = vi.fn<CheckRun>(async () => 'https://github.com/o/r/runs/1');
  const limits = { ...fakeSite.limits, annotations: 2 };
  const pullRequest = vi.fn(async () => pullDetails({ headSha: head }));
  return Object.assign(fakeForge({ identity: app, limits, pullRequest }), { setCheckRun });
}

describe('a check-run write', () => {
  it('posts a check run, rendered, when the app may post them', async () => {
    const forge = appForge();
    const { writer, events } = writeAs(forge);
    const [record] = await writer.write([checkRun()]);
    expect(record).toMatchObject({ outcome: 'applied', ref: 'https://github.com/o/r/runs/1' });
    expect(forge.setCheckRun).toHaveBeenCalledWith({
      ...checkRun().payload,
      summary: `report\n\n${own}`,
      annotations: [{ ...finding, message: 'leak `@x`' }],
    });
    expect(forge.setStatus).not.toHaveBeenCalled();
    expect(events[0]?.payload).toMatchObject({ kind: 'check-run', identity: 'app:tolva-bot' });
  });

  it('keeps no more annotations than the forge takes on one run', async () => {
    const forge = appForge();
    await writeAs(forge).writer.write([checkRun([finding, finding, finding])]);
    expect(forge.setCheckRun.mock.calls[0]?.[0].annotations).toHaveLength(2);
  });

  it('falls back to a commit status with the title as its description for a user token', async () => {
    const pullRequest = vi.fn(async () => pullDetails({ headSha: head }));
    const forge = fakeForge({ identity: user, pullRequest });
    const { writer, events } = writeAs(forge);
    const [record] = await writer.write([checkRun()]);
    expect(record).toMatchObject({ outcome: 'applied', write: { kind: 'status' } });
    expect(forge.setStatus).toHaveBeenCalledWith(
      head,
      'tolva/verify',
      'pending',
      'tolva: needs a decision',
    );
    expect(events[0]?.payload).toMatchObject({ kind: 'status', identity: 'user:GH_TOKEN' });
  });

  it('drops the run as stale when the head moved', async () => {
    const forge = appForge();
    vi.mocked(forge.pullRequest).mockResolvedValue(pullDetails({ headSha: 'm'.repeat(40) }));
    const [record] = await writeAs(forge).writer.write([checkRun()]);
    expect(record?.outcome).toBe('stale');
    expect(forge.setCheckRun).not.toHaveBeenCalled();
  });

  it('posts nothing on a dry run', async () => {
    const forge = appForge();
    const [record] = await writeAs(forge, true).writer.write([checkRun()]);
    expect(record).toMatchObject({ outcome: 'dry-run', write: { kind: 'check-run' } });
    expect(forge.setCheckRun).not.toHaveBeenCalled();
  });
});
