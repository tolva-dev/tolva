import type { IncomingMessage } from 'node:http';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { embeddedElsewhere, sentFromHere } from './headers.ts';
import { recording } from './recordings.ts';

describe('recording', () => {
  let base = '';
  let root = '';
  afterAll(() => rm(base, { recursive: true, force: true }));
  beforeAll(async () => {
    base = await mkdtemp(join(tmpdir(), 'tolva-recordings-'));
    root = join(base, 'recordings');
    await mkdir(join(root, 'o', 'r', 'run'), { recursive: true });
    await writeFile(join(root, 'o', 'r', 'run', 'stdout.txt'), '<b>out</b>');
    await writeFile(join(root, 'o', 'r', 'run', 'page.html'), '<script>x</script>');
    await writeFile(join(root, 'o', 'r', 'run', '<x>.png'), 'png');
    await writeFile(join(base, 'secret.txt'), 'secret');
    await symlink(join(base, 'secret.txt'), join(root, 'o', 'r', 'run', 'link.txt'));
  });

  it('serves text as plain text that runs nothing', async () => {
    const served = await recording(root, 'o/r/run/stdout.txt');
    expect(served.status).toBe(200);
    expect(served.headers['content-type']).toBe('text/plain; charset=utf-8');
    expect(served.headers['content-security-policy']).toContain('sandbox');
    expect(String(served.body)).toBe('<b>out</b>');
  });

  it('downloads anything it does not know', async () => {
    const served = await recording(root, 'o/r/run/page.html');
    expect(served.headers['content-disposition']).toBe('attachment');
    expect(served.headers['content-type']).toBe('application/octet-stream');
  });

  it('lists a directory with escaped names', async () => {
    const served = await recording(root, 'o/r/run');
    expect(String(served.body)).toContain(
      'href="/recordings/o/r/run/%3Cx%3E.png">&lt;x&gt;.png</a>',
    );
  });

  it.each([
    '../secret.txt',
    'o/r/run/..%2F..%2F..%2F..%2Fsecret.txt',
    'o/r/run/link.txt',
    'o/%00',
    'o/r/run/missing.txt',
    '%E0%A4%A',
  ])('does not serve %s', async (path) => {
    expect((await recording(root, path)).status).toBe(404);
  });
});

const request = (headers: Record<string, string>) => ({ headers }) as unknown as IncomingMessage;

describe('who sent a request', () => {
  it.each([
    [{}, false, true],
    [{ 'sec-fetch-site': 'same-origin', 'sec-fetch-dest': 'empty' }, false, true],
    [{ 'sec-fetch-site': 'none', 'sec-fetch-dest': 'document' }, false, true],
    [{ 'sec-fetch-site': 'cross-site', 'sec-fetch-dest': 'document' }, false, false],
    [{ 'sec-fetch-site': 'cross-site', 'sec-fetch-dest': 'image' }, true, false],
    [{ 'sec-fetch-site': 'same-site', 'sec-fetch-dest': 'script' }, true, false],
  ])('%j', (headers, embedded, here) => {
    expect(embeddedElsewhere(request(headers))).toBe(embedded);
    expect(sentFromHere(request(headers))).toBe(here);
  });
});
