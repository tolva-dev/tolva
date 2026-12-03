import { readFile } from 'node:fs/promises';
import { isAbsolute, join, normalize } from 'node:path';
import type { ToolRequirement } from '@tolva/core';
import { embeddedSha256, type EmbeddedChecksums } from './checksums.ts';
import type { Launch } from './launch.ts';
import { sha256Of } from './sha256.ts';

/** Where the npm packages of a tool's builds are installed: next to tolva itself. */
export interface PackageLookup {
  /** The directory of an installed package as tolva resolves it; undefined when absent. */
  locate(name: string): string | undefined;
  /** This platform's key in `prebuilt.platforms`, such as `linux-x64-gnu`. */
  platform: string;
  /** How to start a WebAssembly module: Node.js with tolva's WASI runner; the module follows. */
  wasi: Launch;
  /** The checksums embedded in this build of tolva; none in a development build. */
  checksums?: EmbeddedChecksums;
}

/** Which build: this platform's executable, or the WebAssembly module. */
export type BuildKind = 'platform' | 'wasm';

/**
 * How to start the tool's build of `kind` from its installed package; undefined when the package
 * is absent, is another version, or (in a development build) its file does not have the SHA-256
 * the package declares; why it is refused when its file does not have the SHA-256 embedded at release.
 */
export async function prebuiltLaunch(
  tool: ToolRequirement,
  kind: BuildKind,
  lookup: PackageLookup,
): Promise<Launch | string | undefined> {
  const name =
    kind === 'platform' ? tool.prebuilt?.platforms[lookup.platform] : tool.prebuilt?.wasm;
  const dir = name === undefined ? undefined : lookup.locate(name);
  if (name === undefined || dir === undefined) return undefined;
  const expected = embeddedSha256(lookup.checksums ?? {}, name, tool.version);
  const file = await verifiedFile(dir, tool.version, expected);
  if (typeof file !== 'object') return file;
  const { path, sha256 } = file;
  if (kind === 'platform') return { command: path, prefix: [], sha256 };
  return { command: lookup.wasi.command, prefix: [...lookup.wasi.prefix, path], sha256 };
}

/** A package's file and its SHA-256. */
export interface VerifiedFile {
  path: string;
  sha256: string;
}

/**
 * The package's `tolvaTool` file when the package is `version` and the file has the `embedded`
 * SHA-256, or the one the package declares when nothing is embedded for the version; why it is
 * refused when it does not have the embedded one.
 */
export async function verifiedFile(
  dir: string,
  version: string,
  embedded?: string,
): Promise<VerifiedFile | string | undefined> {
  const manifest = await readManifest(dir);
  const entry = manifest?.tolvaTool;
  if (manifest?.version !== version.replace(/^v/, '') || !entry || !staysInside(entry.file))
    return undefined;
  const path = join(dir, entry.file);
  const sha256 = await sha256Of(path);
  if (sha256 !== undefined && sha256 === (embedded ?? entry.sha256)) return { path, sha256 };
  return embedded === undefined ? undefined : refusal(manifest.name ?? dir, manifest.version);
}

interface Manifest {
  name?: string;
  version?: string;
  tolvaTool?: { file: string; sha256: string };
}

function refusal(name: string, version: string): string {
  return `${name} ${version} does not have the SHA-256 tolva embedded at release; reinstall tolva`;
}

async function readManifest(dir: string): Promise<Manifest | undefined> {
  const text = await readFile(join(dir, 'package.json'), 'utf8').catch(() => undefined);
  if (text === undefined) return undefined;
  try {
    return JSON.parse(text) as Manifest;
  } catch {
    return undefined;
  }
}

function staysInside(file: unknown): file is string {
  return typeof file === 'string' && !isAbsolute(file) && !normalize(file).startsWith('..');
}
