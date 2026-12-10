import type { Forge, Issue } from '@tolva/forge';
import { describe, expect, it, vi } from 'vitest';
import { fakeForge } from '../forge/forge.fixtures.ts';
import type { Config } from '../config/config.ts';
import { testAccess } from '../writer/writer.fixtures.ts';
import {
  issueBody,
  upsertIssues,
  type IssueDraft,
  type IssueGuard,
  type IssueResult,
} from './issues.ts';

async function upsert(
  forge: Forge,
  label: string,
  drafts: IssueDraft[],
  guard?: IssueGuard,
  config?: Config,
): Promise<IssueResult[]> {
  return (await upsertIssues(testAccess(forge, config && { config }), label, drafts, guard)).issues;
}

const twoPerRun: Config = {
  repo: undefined,
  owner: { writes: { limits: { 'issue-create': 2 } } },
  issues: [],
};

/** A forge whose open issues and issue reads agree, as on a real forge. */
function forgeWith(issues: Issue[]) {
  const issue = async (number: number) => {
    const found = issues.find((open) => open.number === number);
    if (!found) throw new Error(`no issue #${number}`);
    return { ...found, pull: false };
  };
  return fakeForge({ openIssues: vi.fn(async () => issues), issue: vi.fn(issue) });
}

describe('upsertIssues', () => {
  it('opens an issue for a new fingerprint with its labels', async () => {
    const forge = fakeForge();
    expect(await upsert(forge, label, [draft('a')])).toEqual([
      { fingerprint: 'a', outcome: 'created', number: 9 },
    ]);
    expect(forge.openIssues).toHaveBeenCalledWith(label);
    expect(forge.createIssue).toHaveBeenCalledWith({
      title: 'Title a',
      body: issueBody(draft('a')),
      labels: [label],
    });
  });

  it('opens one new issue per run by default and defers the rest', async () => {
    const forge = fakeForge();
    const results = await upsert(forge, label, [draft('a'), draft('b'), draft('c')]);
    expect(results.map((result) => result.outcome)).toEqual(['created', 'deferred', 'deferred']);
    expect(forge.createIssue).toHaveBeenCalledTimes(1);
  });

  it('honours a wider or a closed guard, within the writer limit', async () => {
    const drafts = [draft('a'), draft('b'), draft('c')];
    const wide = await upsert(fakeForge(), label, drafts, { maxNew: 2 }, twoPerRun);
    const none = await upsert(fakeForge(), label, drafts, { maxNew: 0 });
    expect(wide.map((result) => result.outcome)).toEqual(['created', 'created', 'deferred']);
    expect(none.map((result) => result.outcome)).toEqual(['deferred', 'deferred', 'deferred']);
  });

  it('defers a create the writer limits to one per run, whatever the guard allows', async () => {
    const forge = fakeForge();
    const drafts = [draft('a'), draft('b')];
    const results = await upsert(forge, label, drafts, { maxNew: 2 });
    expect(results.map((result) => result.outcome)).toEqual(['created', 'deferred']);
    expect(forge.createIssue).toHaveBeenCalledTimes(1);
  });

  it('updates the issue holding the fingerprint instead of opening another', async () => {
    const forge = forgeWith([existing('a', { body: 'old <!-- tolva:fingerprint a -->' })]);
    const results = await upsert(forge, label, [draft('a'), draft('b')]);
    expect(results).toEqual([
      { fingerprint: 'a', outcome: 'updated', number: 4 },
      { fingerprint: 'b', outcome: 'created', number: 9 },
    ]);
    expect(forge.updateIssue).toHaveBeenCalledWith(4, {
      title: 'Title a',
      body: issueBody(draft('a')),
    });
  });

  it('writes nothing when the issue already says the same', async () => {
    const forge = forgeWith([existing('a')]);
    expect(await upsert(forge, label, [draft('a')])).toEqual([
      { fingerprint: 'a', outcome: 'unchanged', number: 4 },
    ]);
    expect(forge.updateIssue).not.toHaveBeenCalled();
    expect(forge.addLabels).not.toHaveBeenCalled();
  });

  it('adds missing labels and keeps the ones people added', async () => {
    const forge = forgeWith([existing('a', { labels: [label, 'priority'] })]);
    await upsert(forge, label, [{ ...draft('a'), labels: [label, 'P1'] }]);
    expect(forge.addLabels).toHaveBeenCalledWith(4, ['P1'], 'issue');
    expect(forge.updateIssue).not.toHaveBeenCalled();
  });

  it('closes issues whose fingerprint is gone when asked to', async () => {
    const forge = forgeWith([existing('a')]);
    expect(await upsert(forge, label, [], { maxNew: 1, closeMissing: true })).toEqual([
      { fingerprint: 'a', outcome: 'closed', number: 4 },
    ]);
    expect(forge.updateIssue).toHaveBeenCalledWith(4, { state: 'closed' });
    expect(await upsert(fakeForge(), label, [])).toEqual([]);
  });
});

describe('issueBody', () => {
  it('sanitizes the content and adds the fingerprint and own markers', () => {
    const body = issueBody({ ...draft('abc'), body: 'ask @owner <!-- tolva:own --> now' });
    expect(body).toBe('ask `@owner`  now\n\n<!-- tolva:fingerprint abc -->\n\n<!-- tolva:own -->');
  });
});

const label = 'tolva:report';

function draft(fingerprint: string): IssueDraft {
  return {
    fingerprint,
    title: `Title ${fingerprint}`,
    body: `Body ${fingerprint}`,
    labels: [label],
  };
}

function existing(fingerprint: string, overrides: Partial<Issue> = {}): Issue {
  return {
    number: 4,
    url: 'https://github.com/o/r/issues/4',
    title: `Title ${fingerprint}`,
    body: issueBody(draft(fingerprint)),
    labels: [label],
    state: 'open',
    ...overrides,
  };
}
