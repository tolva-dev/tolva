import { mkdir, mkdtemp, readFile, stat, symlink, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createRecorder, recordingId, type Recording } from './recorder.ts';
import { pruneRecordings } from './prune.ts';
import { cappedStream } from './streams.ts';

const scope = { repo: 'o/r', subject: 'pull/5', version: 'abcdef0123456789' };
const output = {
  stdout: 'printed ghs-0123456789\n',
  stderr: 'warned\n',
  exitCode: 1,
  timedOut: false,
};
const recording = (tree: string, files: string[] = []): Recording => ({
  ...{ method: 'claim', name: 'greet: Prints hello.', side: 'head', command: 'node greet.js' },
  ...{ output, tree, files },
});

describe('cappedStream', () => {
  it.each([
    ['short', 10, 'short'],
    ['0123456789abcdef', 6, '[tolva: first 10 bytes cut]\nabcdef'],
  ])('keeps the end of %j within %d bytes', (text, max, expected) => {
    expect(cappedStream(text, max)).toBe(expected);
  });
});

describe('recordingId', () => {
  it('names the verification, the run, and the side as a path', () => {
    expect(recordingId(scope, recording('/t'))).toMatch(
      /^o\/r\/pull-5\/abcdef012345\/claim-greet-prints-hello-[0-9a-f]{8}\/head$/,
    );
  });
});

describe('createRecorder', () => {
  it('keeps the redacted streams, what ran, and the declared files inside the worktree', async () => {
    const root = await mkdtemp(join(tmpdir(), 'tolva-rec-'));
    const tree = await mkdtemp(join(tmpdir(), 'tolva-tree-'));
    await mkdir(join(tree, 'out'));
    await writeFile(join(tree, 'out', 'shot.png'), 'png');
    await writeFile(join(root, 'secret'), 'private');
    await symlink(join(root, 'secret'), join(tree, 'out', 'link.png'));
    const files = ['out/shot.png', 'out/link.png', 'out/missing.png'];
    const recorder = createRecorder(root, scope, { GH_TOKEN: 'ghs-0123456789' });
    const id = await recorder.keep(recording(tree, files));
    const dir = join(root, id ?? '');
    expect(await readFile(join(dir, 'stdout.txt'), 'utf8')).toBe('printed ***\n');
    expect(await readFile(join(dir, 'files', '1-shot.png'), 'utf8')).toBe('png');
    expect(JSON.parse(await readFile(join(dir, 'run.json'), 'utf8'))).toEqual({
      ...{ command: 'node greet.js', exitCode: 1, timedOut: false, stdout: 'stdout.txt' },
      files: [
        { path: 'out/shot.png', kept: 'files/1-shot.png' },
        { path: 'out/link.png', skipped: 'not a regular file' },
        { path: 'out/missing.png', skipped: 'not written' },
      ],
    });
    expect((await stat(join(dir, 'stdout.txt'))).mode & 0o777).toBe(0o600);
  });

  it('keeps byte outputs as bytes: stdout and what a check wrote, secret values masked', async () => {
    const root = await mkdtemp(join(tmpdir(), 'tolva-rec-'));
    const binary = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('ghs-0123456789')]);
    const bytes = { ...output, stdout: binary.toString(), stdoutBytes: binary };
    const written = { 'img/a.png': new Uint8Array([0x89, 0x50, 0xff]), 'b.txt': 'text' };
    const recorder = createRecorder(root, scope, { GH_TOKEN: 'ghs-0123456789' });
    const id = await recorder.keep({ ...recording('/t'), output: bytes, written });
    const dir = join(root, id ?? '');
    expect(await readFile(join(dir, 'stdout.bin'))).toEqual(
      Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('***')]),
    );
    expect(await readFile(join(dir, 'out', 'img', 'a.png'))).toEqual(
      Buffer.from([0x89, 0x50, 0xff]),
    );
    expect(await readFile(join(dir, 'out', 'b.txt'), 'utf8')).toBe('text');
    expect(JSON.parse(await readFile(join(dir, 'run.json'), 'utf8'))).toMatchObject({
      stdout: 'stdout.bin',
      written: [
        { path: 'img/a.png', kept: 'out/img/a.png' },
        { path: 'b.txt', kept: 'out/b.txt' },
      ],
    });
  });

  it('loses the recording, not the run, when it cannot write', async () => {
    const file = join(await mkdtemp(join(tmpdir(), 'tolva-rec-')), 'file');
    await writeFile(file, '');
    expect(await createRecorder(file, scope, {}).keep(recording('/t'))).toBeUndefined();
  });
});

describe('pruneRecordings', () => {
  it('removes the verifications last written before the cutoff', async () => {
    const root = await mkdtemp(join(tmpdir(), 'tolva-rec-'));
    const old = join(root, 'o', 'r', 'pull-5', 'aaa');
    const fresh = join(root, 'o', 'r', 'pull-6', 'bbb');
    await Promise.all([mkdir(old, { recursive: true }), mkdir(fresh, { recursive: true })]);
    await utimes(old, new Date('2026-01-01'), new Date('2026-01-01'));
    expect(pruneRecordings(root, Date.parse('2026-06-01'))).toBe(1);
    await expect(stat(old)).rejects.toThrow();
    expect((await stat(fresh)).isDirectory()).toBe(true);
    expect(pruneRecordings(join(root, 'missing'), Date.now())).toBe(0);
  });
});
