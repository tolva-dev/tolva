import { describe, expect, it, vi } from 'vitest';
import type { Request } from './client.ts';
import { issues } from './issues.ts';
import { subjects } from './subjects.ts';

const found = (iid: number, description: string, state: string) => ({
  ...{ iid, web_url: `u/${iid}`, title: `Issue ${iid}`, description, labels: ['tolva:x'], state },
});

function issuesAnswering(list: unknown[]) {
  const request = vi.fn(async () => list);
  const typed = request as unknown as Request;
  return { request, forge: issues(typed, subjects(typed)) };
}

describe('gitlab issues', () => {
  it('lists every issue with the label, open or closed', async () => {
    const { request, forge } = issuesAnswering([found(4, 'body', 'closed')]);
    expect(await forge.labeledIssues('tolva:x y')).toMatchObject([{ number: 4, state: 'closed' }]);
    expect(request).toHaveBeenCalledWith(
      'GET',
      '/issues?state=all&labels=tolva%3Ax%20y&order_by=created_at&sort=desc&per_page=100',
    );
  });

  it.each<[string, unknown[], number | undefined]>([
    [
      'the open issue with the marker',
      [found(5, 'm', 'closed'), found(4, 'x m', 'opened'), found(3, 'none', 'opened')],
      4,
    ],
    ['a closed one when none is open', [found(5, 'none', 'opened'), found(3, 'm', 'closed')], 3],
    ['none without the marker', [found(5, 'none', 'opened')], undefined],
  ])('finds %s', async (_, list, number) => {
    const { forge } = issuesAnswering(list);
    expect((await forge.findIssue('m', 'tolva:x'))?.number).toBe(number);
  });
});
