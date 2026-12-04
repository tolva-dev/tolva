import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ToolRequirement } from '@tolva/core';
import type { EmbeddedChecksums } from './checksums.ts';
import type { PackageLookup } from './prebuilt.ts';
import { temporaryDirectory } from '../temporary.fixtures.ts';

export const engine: ToolRequirement = {
  name: 'engine',
  version: '0.5.0',
  launcher: 'binary',
  prebuilt: { platforms: { 'linux-x64-gnu': '@x/engine-linux' }, wasm: '@x/engine-wasm' },
  run: [],
};

export interface FakePackage {
  version?: string;
  file?: string;
  content?: string;
  /** The checksum the package declares; the content's when omitted. */
  sha256?: string;
}

/** The SHA-256 of a fake package's file: its `content`, or the default content for `name`. */
export function contentSha256(name: string, content = `${name} build`): string {
  return createHash('sha256').update(content).digest('hex');
}

/** A directory of installed packages and the lookup that finds them on `linux-x64-gnu`. */
export async function installed(
  packages: Record<string, FakePackage>,
  checksums: EmbeddedChecksums = {},
): Promise<PackageLookup> {
  const root = await temporaryDirectory('tolva-packages-');
  await Promise.all(Object.entries(packages).map(([name, each]) => install(root, name, each)));
  return {
    locate: (name) => (name in packages ? join(root, name) : undefined),
    platform: 'linux-x64-gnu',
    wasi: { command: 'node', prefix: ['wasi-run.js'] },
    checksums,
  };
}

async function install(root: string, name: string, fake: FakePackage) {
  const dir = join(root, name);
  const file = fake.file ?? 'bin/engine';
  const content = fake.content ?? `${name} build`;
  const sha256 = fake.sha256 ?? contentSha256(name, content);
  await mkdir(join(dir, 'bin'), { recursive: true });
  await writeFile(join(dir, 'bin/engine'), content);
  const manifest = { name, version: fake.version ?? '0.5.0', tolvaTool: { file, sha256 } };
  await writeFile(join(dir, 'package.json'), JSON.stringify(manifest));
}
