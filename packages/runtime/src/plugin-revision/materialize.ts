import { existsSync, rmSync } from 'node:fs';
import { mkdir, symlink, writeFile } from 'node:fs/promises';
import { dirname, join, posix } from 'node:path';
import type { FileSystem } from '@tolva/core';
import { CliError } from '../cli/errors.ts';
import { gitFileSystem } from '../git/git-filesystem.ts';
import { escapes, localReferences, manifestPaths } from './imports.ts';
import { tempDir } from '../storage/temp.ts';

/**
 * The absolute path of a copy of the repository plugin at `specifier` (relative to `root`) as it is
 * at `revision`, with the files it imports relatively, beside the nearest `package.json` files, and
 * with `root`'s `node_modules` linked in. Fails when any imported file is not in that revision.
 */
export function materializePlugin(root: string, revision: string, specifier: string) {
  const key = `${root}\0${revision}\0${specifier}`;
  return cached(copies, key, () => copyPlugin(root, revision, specifier));
}

/**
 * Forgets every materialized revision and removes its scratch directory, for a long-running process
 * between passes when nothing runs: without it each new default-branch commit leaves a copy and its
 * map entries behind for the life of the daemon. Later loads materialize afresh.
 */
export function releasePluginRevisions(): number {
  const released = made.length;
  removeScratches();
  made.length = 0;
  [copies, scratches, written].forEach((map) => map.clear());
  return released;
}

interface Scratch {
  dir: string;
  fs: FileSystem;
}

const copies = new Map<string, Promise<string>>();
const scratches = new Map<string, Promise<Scratch>>();
const written = new Map<string, Promise<void>>();
const made: string[] = [];

async function copyPlugin(root: string, revision: string, specifier: string): Promise<string> {
  const entry = posix.normalize(specifier);
  const fail = (reason: string) =>
    new CliError(`cannot load plugin ${specifier} from ${revision}: ${reason}`);
  if (escapes(entry)) throw fail('the path leaves the repository');
  const { dir, fs } = await scratchFor(root, revision);
  const files = await gather(fs, [entry], fail);
  const manifests = await gatherOptional(fs, [...files.keys()].flatMap(manifestPaths));
  await Promise.all([...files, ...manifests].map(([path, source]) => put(dir, path, source)));
  return join(dir, entry);
}

/** Every file `paths` reach through relative imports; a missing import is refused. */
async function gather(
  fs: FileSystem,
  paths: string[],
  fail: (reason: string) => Error,
  files = new Map<string, string>(),
): Promise<Map<string, string>> {
  const fresh = [...new Set(paths)].filter((path) => !files.has(path));
  const outside = fresh.find(escapes);
  if (outside) throw fail(`${outside} leaves the repository`);
  const read = await gatherOptional(fs, fresh);
  const missing = fresh.find((path) => !read.some(([found]) => found === path));
  if (missing) throw fail(`${missing} is not in that revision`);
  read.forEach(([path, source]) => files.set(path, source));
  const references = read.map(([path, source]) => localReferences(path, source));
  await gatherAssets(
    fs,
    references.flatMap((r) => r.optional),
    files,
  );
  const next = references.flatMap((r) => r.required);
  return next.some((path) => !files.has(path)) ? gather(fs, next, fail, files) : files;
}

async function gatherAssets(
  fs: FileSystem,
  paths: string[],
  files: Map<string, string>,
): Promise<void> {
  const assets = await gatherOptional(
    fs,
    paths.filter((path) => !escapes(path)),
  );
  assets.forEach(([path, source]) => files.set(path, source));
}

async function gatherOptional(fs: FileSystem, paths: string[]): Promise<[string, string][]> {
  const read = await Promise.all(
    [...new Set(paths)].map(async (path) => [path, await fs.read(path)] as const),
  );
  return read.filter((entry): entry is [string, string] => entry[1] !== undefined);
}

/** Writes each file once, so plugins sharing a module never import it while it is rewritten. */
function put(dir: string, path: string, source: string): Promise<void> {
  const target = join(dir, path);
  return cached(written, target, () => write(target, source));
}

async function write(target: string, source: string): Promise<void> {
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, source);
}

function scratchFor(root: string, revision: string): Promise<Scratch> {
  const key = `${root}\0${revision}`;
  return cached(scratches, key, () => makeScratch(root, revision));
}

async function makeScratch(root: string, revision: string): Promise<Scratch> {
  const dir = await tempDir('plugins-');
  if (made.push(dir) === 1 && !exitHooked) hookExit();
  const modules = join(root, 'node_modules');
  if (existsSync(modules)) await symlink(modules, join(dir, 'node_modules'), 'dir');
  return { dir, fs: await gitFileSystem(root, revision) };
}

let exitHooked = false;

function hookExit(): void {
  exitHooked = true;
  process.once('exit', removeScratches);
}

function removeScratches(): void {
  made.forEach((dir) => rmSync(dir, { recursive: true, force: true }));
}

function cached<T>(cache: Map<string, T>, key: string, make: () => T): T {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key) as T;
}
