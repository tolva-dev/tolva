import type { Issue } from '@tolva/forge';
import { describe, expect, it, vi } from 'vitest';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { plannedBody } from '../../stage/build/build.fixtures.ts';
import { plannedWork } from './plan.ts';

const labels = ['tolva:idea', 'tolva:spec-approved', 'tolva:features-goal'];

function idea(extra: string[] = []): Issue {
  const body = plannedBody();
  return {
    number: 5,
    url: 'u/5',
    title: 'Export orders',
    body,
    labels: [...labels, ...extra],
    state: 'open',
  };
}

function forgeWith(issue: Issue, labeled: Issue[] = []) {
  return fakeForge({
    openIssues: vi.fn(async (label: string) => (label === 'tolva:features-goal' ? [issue] : [])),
    labeledIssues: vi.fn(async () => labeled),
  });
}

const opened: Issue = {
  number: 21,
  url: 'u/21',
  title: 'Add a CSV writer',
  body: 'x\n<!-- tolva:fingerprint plan/5/csv-writer -->',
  labels: ['tolva:planned'],
  state: 'open',
};

describe('plannedWork', () => {
  it('lists the items of a recorded Build plan that have no issue yet', async () => {
    const work = await plannedWork(forgeWith(idea(), [opened]));
    expect(work).toEqual([
      {
        id: 'build/5',
        title: 'Export orders (#5)',
        summary: expect.stringContaining('- `cancel-mail`: Email the owner on cancel'),
      },
    ]);
    expect(work[0]?.summary).not.toContain('csv-writer');
  });

  it('lists nothing once the idea is planned', async () => {
    expect(await plannedWork(forgeWith(idea(['tolva:planned'])))).toEqual([]);
  });
});
