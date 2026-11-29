import type { Issue } from '@tolva/forge';
import { describe, expect, it, vi } from 'vitest';
import { fakeForge } from '../forge/forge.fixtures.ts';
import { issueBody, upsertIssues, type IssueDraft } from './issues.ts';

describe('upsertIssues', () => {
  it('opens an issue for a new fingerprint with its labels', async () => {
    const forge = fakeForge();
    expect(await upsertIssues(forge, label, [draft('a')])).toEqual([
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
    const results = await upsertIssues(forge, label, [draft('a'), draft('b'), draft('c')]);
    expect(results.map((result) => result.outcome)).toEqual(['created', 'deferred', 'deferred']);
    expect(forge.createIssue).toHaveBeenCalledTimes(1);
  });

  it('honours a wider or a closed guard', async () => {
    const drafts = [draft('a'), draft('b'), draft('c')];
    const wide = await upsertIssues(fakeForge(), label, drafts, { maxNew: 2 });
    const none = await upsertIssues(fakeForge(), label, drafts, { maxNew: 0 });
    expect(wide.map((result) => result.outcome)).toEqual(['created', 'created', 'deferred']);
    expect(none.map((result) => result.outcome)).toEqual(['deferred', 'deferred', 'deferred']);
  });

  it('updates the issue holding the fingerprint instead of opening another', async () => {
    const forge = fakeForge({
      openIssues: vi.fn(async () => [existing('a', { body: 'old <!-- tolva:fingerprint a -->' })]),
    });
    const results = await upsertIssues(forge, label, [draft('a'), draft('b')]);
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
    const forge = fakeForge({ openIssues: vi.fn(async () => [existing('a')]) });
    expect(await upsertIssues(forge, label, [draft('a')])).toEqual([
      { fingerprint: 'a', outcome: 'unchanged', number: 4 },
    ]);
    expect(forge.updateIssue).not.toHaveBeenCalled();
    expect(forge.addLabels).not.toHaveBeenCalled();
  });

  it('adds missing labels and keeps the ones people added', async () => {
    const forge = fakeForge({
      openIssues: vi.fn(async () => [existing('a', { labels: [label, 'priority'] })]),
    });
    await upsertIssues(forge, label, [{ ...draft('a'), labels: [label, 'P1'] }]);
    expect(forge.addLabels).toHaveBeenCalledWith(4, ['P1']);
    expect(forge.updateIssue).not.toHaveBeenCalled();
  });

  it('closes issues whose fingerprint is gone when asked to', async () => {
    const forge = fakeForge({ openIssues: vi.fn(async () => [existing('a')]) });
    expect(await upsertIssues(forge, label, [], { maxNew: 1, closeMissing: true })).toEqual([
      { fingerprint: 'a', outcome: 'closed', number: 4 },
    ]);
    expect(forge.updateIssue).toHaveBeenCalledWith(4, { state: 'closed' });
    expect(await upsertIssues(fakeForge(), label, [])).toEqual([]);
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
