import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, onTestFinished } from 'vitest';
import { tolvaMetricsTool } from '../packages/plugin/src/index.ts';
import {
  addOptionalDependencies,
  assetName,
  crateVersion,
  enginePackages,
  manifestOf,
  pack,
  type EnginePackage,
} from './engine-packages.ts';

function byKey(key: string): EnginePackage {
  const found = enginePackages().find((engine) => engine.key === key);
  if (!found) throw new Error(`no engine package ${key}`);
  return found;
}

describe('engine packages', () => {
  it('has a package per platform the tool looks up, and the WebAssembly one', () => {
    expect(enginePackages().map((engine) => engine.name)).toEqual([
      ...Object.values(tolvaMetricsTool.prebuilt?.platforms ?? {}),
      tolvaMetricsTool.prebuilt?.wasm,
    ]);
  });

  it('publishes at the version of the crate', () => {
    const cargo = readFileSync('crates/tolva-metrics/Cargo.toml', 'utf8');
    expect(crateVersion(cargo)).toBe(tolvaMetricsTool.version);
  });

  it.each([
    ['linux-arm64-musl', { os: ['linux'], cpu: ['arm64'], libc: ['musl'] }],
    ['linux-x64-gnu', { os: ['linux'], cpu: ['x64'], libc: ['glibc'] }],
    ['win32-x64', { os: ['win32'], cpu: ['x64'], files: ['bin'] }],
    [
      'wasm',
      { files: ['tolva-metrics.wasm'], tolvaTool: { file: 'tolva-metrics.wasm', sha256: 'ab' } },
    ],
  ])('limits the %s package to its platform', (key, fields) => {
    const manifest = manifestOf(byKey(key), '0.5.0', 'ab');
    expect(manifest).toMatchObject({ version: '0.5.0', ...fields });
  });

  it.each([
    ['linux-x64-gnu', 'tolva-metrics-0.5.0-linux-x64-gnu'],
    ['win32-x64', 'tolva-metrics-0.5.0-win32-x64.exe'],
    ['wasm', 'tolva-metrics-0.5.0.wasm'],
  ])('names the %s release asset %s', (key, name) => {
    expect(assetName(byKey(key), '0.5.0')).toBe(name);
  });

  it('lays out the packages and the release assets with their checksums', () => {
    const dir = scratch('tolva-engine-');
    enginePackages().forEach((engine) => {
      mkdirSync(join(dir, 'artifacts', `engine-${engine.key}`), { recursive: true });
      const file = engine.file.split('/').at(-1) ?? '';
      writeFileSync(join(dir, 'artifacts', `engine-${engine.key}`, file), engine.key);
    });
    pack(join(dir, 'artifacts'), join(dir, 'out'), '0.5.0');
    const sums = readFileSync(join(dir, 'out/assets/SHA256SUMS'), 'utf8');
    const wasm = JSON.parse(readFileSync(join(dir, 'out/packages/wasm/package.json'), 'utf8'));
    expect(sums).toContain('  tolva-metrics-0.5.0-darwin-arm64\n');
    expect(sums).toContain(`${wasm.tolvaTool.sha256}  tolva-metrics-0.5.0.wasm\n`);
    expect(readFileSync(join(dir, 'out/packages/win32-x64/bin/tolva-metrics.exe'), 'utf8')).toBe(
      'win32-x64',
    );
  });

  it('adds every package as an optional dependency at the version', () => {
    const path = join(scratch('tolva-cli-'), 'package.json');
    writeFileSync(path, JSON.stringify({ name: '@tolva/cli', version: '1.0.0' }));
    addOptionalDependencies(path, '0.5.0');
    const manifest = JSON.parse(readFileSync(path, 'utf8'));
    expect(manifest.optionalDependencies['@tolva/metrics-wasm']).toBe('0.5.0');
    expect(Object.keys(manifest.optionalDependencies)).toHaveLength(8);
  });
});

function scratch(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
