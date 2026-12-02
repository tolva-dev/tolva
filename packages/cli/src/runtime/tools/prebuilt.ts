import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { isAbsolute, join, normalize } from 'node:path';
import type { ToolRequirement } from '@tolva/core';
import type { Launch } from './resolve.ts';

/** Where the npm packages of a tool's builds are installed: next to tolva itself. */
export interface PackageLookup {
  /** The directory of an installed package as tolva resolves it; undefined when absent. */
  locate(name: string): string | undefined;
  /** This platform's key in `prebuilt.platforms`, such as `linux-x64-gnu`. */
  platform: string;
  /** How to start a WebAssembly module: Node.js with tolva's WASI runner; the module follows. */
  wasi: Launch;
}

/** Which build: this platform's executable, or the WebAssembly module. */
export type BuildKind = 'platform' | 'wasm';

/**
 * How to start the tool's build of `kind` from its installed package, or undefined when the package
 * is absent, is another version, or its file does not have the SHA-256 the package declares.
 */
export async function prebuiltLaunch(
  tool: ToolRequirement,
  kind: BuildKind,
  lookup: PackageLookup,
): Promise<Launch | undefined> {
  const name =
    kind === 'platform' ? tool.prebuilt?.platforms[lookup.platform] : tool.prebuilt?.wasm;
  const dir = name === undefined ? undefined : lookup.locate(name);
  const file = dir === undefined ? undefined : await verifiedFile(dir, tool.version);
  if (file === undefined) return undefined;
  if (kind === 'platform') return { command: file, prefix: [] };
  return { command: lookup.wasi.command, prefix: [...lookup.wasi.prefix, file] };
}

/** The package's `tolvaTool` file when the package is `version` and the file matches its checksum. */
export async function verifiedFile(dir: string, version: string): Promise<string | undefined> {
  const manifest = await readManifest(dir);
  const entry = manifest?.tolvaTool;
  if (manifest?.version !== version.replace(/^v/, '') || !entry || !staysInside(entry.file))
    return undefined;
  const file = join(dir, entry.file);
  return (await sha256Of(file)) === entry.sha256 ? file : undefined;
}

interface Manifest {
  version?: string;
  tolvaTool?: { file: string; sha256: string };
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

async function sha256Of(file: string): Promise<string | undefined> {
  const bytes = await readFile(file).catch(() => undefined);
  return bytes && createHash('sha256').update(bytes).digest('hex');
}
