import { access, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { manifestFile, servedAssets, webManifest, writeBrandAssets } from './assets.ts';

const directories: string[] = [];

afterEach(async () => {
  await Promise.all(directories.splice(0).map((d) => rm(d, { recursive: true, force: true })));
});

describe('writeBrandAssets', () => {
  it('copies every served file and writes the manifest into a fresh directory', async () => {
    const source = await brandSource();
    const target = join(await temporary(), 'public');
    await writeBrandAssets(directoryUrl(source), directoryUrl(target));
    expect((await readdir(target)).sort()).toEqual([...servedAssets, manifestFile].sort());
    expect(await readFile(join(target, 'og.png'), 'utf8')).toBe('og.png');
    expect(JSON.parse(await readFile(join(target, manifestFile), 'utf8'))).toEqual(webManifest());
  });
});

describe('servedAssets', () => {
  it.each(servedAssets)('%s exists in docs/assets/brand', async (file) => {
    await expect(
      access(new URL(`../../../docs/assets/brand/${file}`, import.meta.url)),
    ).resolves.toBeUndefined();
  });
});

describe('webManifest', () => {
  it('lists served icons by relative path', () => {
    const icons = webManifest().icons.map((icon) => icon.src);
    expect(icons.every((src) => (servedAssets as readonly string[]).includes(src))).toBe(true);
    expect(icons.every((src) => !src.startsWith('/'))).toBe(true);
  });
});

async function brandSource(): Promise<string> {
  const directory = await temporary();
  await Promise.all(servedAssets.map((file) => writeFile(join(directory, file), file)));
  return directory;
}

async function temporary(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'tolva-brand-'));
  directories.push(directory);
  return directory;
}

function directoryUrl(path: string): URL {
  return pathToFileURL(`${path}/`);
}
