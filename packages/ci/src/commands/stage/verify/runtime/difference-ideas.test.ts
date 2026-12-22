import { differenceFingerprint } from '@tolva/core';
import { describe, expect, it, vi } from 'vitest';
import { optedIn, payloadsOf, pullRequest, verify } from './runtime.fixtures.ts';

const refactor = 'tolva/improve/complexity-long-function';

const config = (extra = '') => ({
  '.tolva/config.yml': [
    'verify:',
    '  runtime:',
    extra,
    '    differential:',
    "      - { name: upper, run: 'sh upper.sh {input}', inputs: 'fixtures/*.txt', compare: stdout }",
    '',
  ].join('\n'),
});
const base = { 'upper.sh': 'tr a-z A-Z < "$1"\n', 'fixtures/a.txt': 'abc\n' };
const accept = differenceFingerprint({ name: 'upper', input: 'fixtures/a.txt' });

function accepted(forge: Parameters<NonNullable<Parameters<typeof verify>[6]>>[0]) {
  const comment = {
    author: 'owner',
    body: `/tolva accept ${accept}`,
    createdAt: '2026-11-30T11:00:00Z',
  };
  vi.mocked(forge.issueComments).mockResolvedValue([comment]);
  vi.mocked(forge.commitDate).mockResolvedValue('2026-11-30T10:00:00Z');
  vi.mocked(forge.canWrite).mockImplementation(async (login) => login === 'owner');
}

async function verifyAccepted(extra: string) {
  const { root, head } = await pullRequest(
    { ...base, ...config(extra) },
    { 'upper.sh': 'cat "$1"\n' },
  );
  return verify(root, head, optedIn, refactor, undefined, undefined, accepted);
}

describe('stage:verify unexplained differences', () => {
  it('files a difference a person accepted as a Build idea when the owner asks', async () => {
    const { code, forge } = await verifyAccepted('    fileDifferences: true');
    expect(code).toBe(0);
    const [issue] = vi.mocked(forge.createIssue).mock.calls[0] ?? [];
    expect(issue).toMatchObject({
      title: 'Explain the behavior change of upper on fixtures/a.txt',
      labels: ['tolva:idea'],
    });
    expect(issue?.body).toContain('#5 was accepted with it');
    expect(issue?.body).toContain('### Base\n\n```text\nexit 0\nABC\n```');
    expect(issue?.body).toContain('### Head\n\n```text\nexit 0\nabc\n```');
  });

  it('files nothing by default', async () => {
    const { code, forge } = await verifyAccepted('');
    expect(code).toBe(0);
    expect(forge.createIssue).not.toHaveBeenCalled();
  });

  it('compares output that is not UTF-8 by its bytes', async () => {
    const bytes = { 'upper.sh': "printf '\\377\\001'\n", 'fixtures/a.txt': '' };
    const { root, head } = await pullRequest(
      { ...bytes, ...config() },
      { 'upper.sh': "printf '\\377\\002'\n" },
    );
    const { code, out, events } = await verify(root, head, optedIn, refactor);
    expect(code).toBe(3);
    expect(payloadsOf(events, 'differential/result')).toEqual([
      {
        name: 'upper',
        input: 'fixtures/a.txt',
        result: 'changed',
        reason: 'stdout differs (bytes)',
      },
    ]);
    expect(out).toMatch(
      /@@ byte 1 @@\n- 2 bytes, sha256 [0-9a-f]{16}\n\+ 2 bytes, sha256 [0-9a-f]{16}/,
    );
  });
});
