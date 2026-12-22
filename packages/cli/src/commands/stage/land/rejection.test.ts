import { describe, expect, it, vi } from 'vitest';
import { improveMarker, reviseBlockedMarker, reviseMarker, type RunEvent } from '@tolva/core';
import type { Gate } from '@tolva/forge';
import { fakeForge, pullDetails } from '@tolva/runtime/forge/forge.fixtures.ts';
import { fakeIo } from '@tolva/runtime/cli/io.fixtures.ts';
import { run } from '@tolva/runtime/cli/run.ts';
import { landCommand } from './index.ts';

const note = '`coverage/lines` before 99.2 %, after 99.2 %';
const rejected: Gate = {
  name: 'tolva/verify',
  conclusion: 'failure',
  title: `tolva: reject: ${note}`,
};
const improve = {
  author: 'tolva[bot]',
  headRef: 'tolva/improve/coverage-lines',
  body: `${improveMarker({ rule: 'coverage/lines', fingerprints: ['c1', 'c2'] })}\nImproves`,
};

async function land(
  pull: Parameters<typeof pullDetails>[0],
  checks: Gate[],
  comments: string[] = [],
) {
  const forge = fakeForge({
    pullRequest: vi.fn(async () => pullDetails(pull)),
    checks: vi.fn(async () => checks),
    comments: vi.fn(async () => comments),
  });
  const events: RunEvent[] = [];
  const io = fakeIo({ '/work/.tolva/config.yml': '' }, { events: (event) => events.push(event) });
  const code = await run(['land', '5'], [landCommand(async () => forge)] as never, io);
  return { code, out: io.out.join('\n'), forge, events };
}

describe('stage:land closes what Verify rejected', () => {
  it('closes tolva’s own change with the indicator before and after, and records it', async () => {
    const { out, forge, events } = await land(improve, [rejected]);
    expect(out).toContain(`rejected (tolva/verify rejected this head: ${note})`);
    expect(forge.closePullRequest).toHaveBeenCalledWith(5);
    expect(forge.merge).not.toHaveBeenCalled();
    const [, , body] = vi.mocked(forge.upsertComment).mock.calls[0] ?? [];
    expect(body).toContain(`- ${note}`);
    expect(body).toContain('cool-down');
    const declined = events.find((event) => event.kind === 'improve/declined');
    expect(declined).toMatchObject({
      subject: { kind: 'repository' },
      version: 'b'.repeat(40),
      payload: { rule: 'coverage/lines', fingerprints: ['c1', 'c2'], outcome: 'rejected', pull: 5 },
    });
  });

  it('waits while Revise has its one try at another failing check', async () => {
    const failing: Gate[] = [rejected, { name: 'build', conclusion: 'failure' }];
    const first = await land(improve, failing);
    expect(first.out).toContain('Revise gets one try');
    expect(first.forge.closePullRequest).not.toHaveBeenCalled();
    const tried = await land(improve, failing, [`fixed ${reviseMarker('h0')}`]);
    expect(tried.forge.closePullRequest).toHaveBeenCalledWith(5);
  });

  it('closes once the agent is blocked on the head, whatever base it was keyed by', async () => {
    const failing: Gate[] = [rejected, { name: 'build', conclusion: 'failure' }];
    const { forge } = await land(improve, failing, [reviseBlockedMarker('h'.repeat(40), 'b1')]);
    expect(forge.closePullRequest).toHaveBeenCalledWith(5);
  });

  it('never closes a person’s pull request, whatever the status says', async () => {
    const { forge } = await land({ author: 'someone', headRef: 'fix/coverage' }, [rejected]);
    expect(forge.closePullRequest).not.toHaveBeenCalled();
  });
});
