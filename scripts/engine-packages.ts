import { createHash } from 'node:crypto';
import { chmodSync, copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tolvaMetricsPackages } from '../packages/plugin/src/code-metrics.ts';

/** One npm package of the engine: a platform's executable, or the WebAssembly module. */
export interface EnginePackage {
  name: string;
  /** The `prebuilt.platforms` key, or `wasm`. */
  key: string;
  /** The file inside the package, which `tolvaTool.file` names. */
  file: string;
}

const repository = 'git+https://github.com/tolva-dev/tolva.git';

/** Every package of the engine, platforms first. */
export function enginePackages(): EnginePackage[] {
  const platforms = Object.entries(tolvaMetricsPackages.platforms).map(([key, name]) => ({
    name,
    key,
    file: key.startsWith('win32') ? 'bin/tolva-metrics.exe' : 'bin/tolva-metrics',
  }));
  const wasm = { name: tolvaMetricsPackages.wasm ?? '', key: 'wasm', file: 'tolva-metrics.wasm' };
  return [...platforms, wasm];
}

/** The version of the engine's crate, which every package is published at. */
export function crateVersion(cargoToml: string): string {
  const version = /^version = "([^"]+)"/m.exec(cargoToml)?.[1];
  if (version === undefined) throw new Error('Cargo.toml has no version');
  return version;
}

/** The `package.json` of one package, with the checksum of its file. */
export function manifestOf(engine: EnginePackage, version: string, sha256: string) {
  const [os, cpu, libc] = engine.key.split('-');
  const platform = engine.key === 'wasm' ? {} : { os: [os], cpu: [cpu] };
  return {
    name: engine.name,
    version,
    description: `tolva-metrics, tolva's tree-sitter metrics engine, for ${engine.key}`,
    license: 'ISC',
    repository: { type: 'git', url: repository, directory: 'crates/tolva-metrics' },
    ...platform,
    ...(libc && { libc: [libc === 'gnu' ? 'glibc' : 'musl'] }),
    files: [engine.file.split('/')[0]],
    preferUnplugged: true,
    tolvaTool: { file: engine.file, sha256 },
  };
}

/** Each package at `version` as an optional dependency, as `@tolva/cli` and the action install them. */
export function optionalDependencies(version: string): Record<string, string> {
  return Object.fromEntries(enginePackages().map((engine) => [engine.name, version]));
}

/** Adds the packages as optional dependencies of the package whose `package.json` is at `path`. */
export function addOptionalDependencies(path: string, version: string): void {
  const manifest = JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>;
  const optional = { optionalDependencies: optionalDependencies(version) };
  writeFileSync(path, `${JSON.stringify({ ...manifest, ...optional }, null, 2)}\n`);
}

/** The name a build has as a GitHub release asset. */
export function assetName(engine: EnginePackage, version: string): string {
  const extension = engine.file.match(/\.(exe|wasm)$/)?.[0] ?? '';
  const platform = engine.key === 'wasm' ? '' : `-${engine.key}`;
  return `tolva-metrics-${version}${platform}${extension}`;
}

/**
 * Lays out every package under `out/packages/<key>` from the builds in `artifacts/engine-<key>/`,
 * and the release assets with their `SHA256SUMS` under `out/assets`.
 */
export function pack(artifacts: string, out: string, version: string): void {
  mkdirSync(join(out, 'assets'), { recursive: true });
  const sums = enginePackages().map((engine) => {
    const source = join(artifacts, `engine-${engine.key}`, engine.file.split('/').at(-1) ?? '');
    const bytes = readFileSync(source);
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    writePackage(
      join(out, 'packages', engine.key),
      engine,
      manifestOf(engine, version, sha256),
      source,
    );
    copyFileSync(source, join(out, 'assets', assetName(engine, version)));
    return `${sha256}  ${assetName(engine, version)}\n`;
  });
  writeFileSync(join(out, 'assets', 'SHA256SUMS'), sums.join(''));
}

function writePackage(dir: string, engine: EnginePackage, manifest: object, source: string) {
  mkdirSync(dirname(join(dir, engine.file)), { recursive: true });
  copyFileSync(source, join(dir, engine.file));
  chmodSync(join(dir, engine.file), 0o755);
  writeFileSync(join(dir, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  copyFileSync('LICENSE', join(dir, 'LICENSE'));
}

if (import.meta.main) {
  const version = crateVersion(readFileSync('crates/tolva-metrics/Cargo.toml', 'utf8'));
  const [command, artifacts = 'artifacts', out = 'engine'] = process.argv.slice(2);
  const print = (value: unknown) => process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
  if (command === 'version') process.stdout.write(`${version}\n`);
  else if (command === 'manifest')
    print({ private: true, type: 'module', optionalDependencies: optionalDependencies(version) });
  else if (command === 'depend') addOptionalDependencies(artifacts, version);
  else if (command === 'pack') pack(artifacts, out, version);
  else
    throw new Error(
      'usage: engine-packages.ts version | manifest | depend <package.json> | pack <artifacts> <out>',
    );
}
