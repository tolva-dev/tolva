import { describe, expect, it, vi } from 'vitest';
import { readCommand, readInClone, repoFlag, type Reader } from './read.ts';

const roots = vi.hoisted(() => ({ repositoryRoot: vi.fn() }));
vi.mock('../../repository-root.ts', () => roots);

function reader(output: string) {
  const invoke = vi.fn(async () => ({ code: 0, output }));
  return { ctx: { cwd: '/here', invoke } as unknown as Reader, invoke };
}

describe('readCommand', () => {
  it.each<[string, string, object]>([
    ['the result of an envelope', '{"result":{"a":1}}', { ok: true, result: { a: 1 } }],
    [
      'the first error of an envelope',
      '{"errors":[{"message":"boom"}]}',
      { ok: false, error: 'boom', missing: false },
    ],
    [
      'plain output as the error',
      'tolva: unknown command quality:x\n',
      { ok: false, error: 'unknown command quality:x', missing: true },
    ],
    ['a non-object as plain output', '42', { ok: false, error: '42', missing: false }],
  ])('reads %s', async (_, output, expected) => {
    const { ctx, invoke } = reader(output);
    expect(await readCommand(ctx, ['quality:x', '--a'])).toEqual(expected);
    expect(invoke).toHaveBeenCalledWith(['quality:x', '--json', '--a'], '/here', expect.anything());
  });
});

describe('readInClone', () => {
  it('reads in the clone of the repository', async () => {
    roots.repositoryRoot.mockResolvedValueOnce({ repo: 'o/r', root: '/clones/o/r' });
    const { ctx, invoke } = reader('{"result":1}');
    expect(await readInClone(ctx, 'o/r', ['repo:status'])).toEqual({ ok: true, result: 1 });
    expect(invoke).toHaveBeenCalledWith(
      ['repo:status', '--json'],
      '/clones/o/r',
      expect.anything(),
    );
  });

  it.each([
    ['is none', () => roots.repositoryRoot.mockResolvedValueOnce(undefined)],
    ['cannot be located', () => roots.repositoryRoot.mockRejectedValueOnce(new Error('no forge'))],
  ])('says there is no clone when it %s', async (_, arrange) => {
    arrange();
    const { ctx, invoke } = reader('{"result":1}');
    expect(await readInClone(ctx, 'o/r', ['repo:status'])).toEqual({
      ok: false,
      error: 'no clone of o/r on this machine',
      missing: false,
    });
    expect(invoke).not.toHaveBeenCalled();
  });
});

describe('repoFlag', () => {
  it.each<[string | undefined, string[]]>([
    ['o/r', ['--repo', 'o/r']],
    [undefined, []],
  ])('is %j for %s', (repo, flag) => {
    expect(repoFlag(repo)).toEqual(flag);
  });
});
