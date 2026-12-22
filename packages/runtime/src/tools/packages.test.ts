import { describe, expect, it } from 'vitest';
import { installedPackages, platformKey, wasiRunner } from './packages.ts';

describe('platformKey', () => {
  it.each([
    ['linux', 'x64', true, 'linux-x64-gnu'],
    ['linux', 'arm64', false, 'linux-arm64-musl'],
    ['darwin', 'arm64', true, 'darwin-arm64'],
    ['win32', 'x64', false, 'win32-x64'],
  ])('%s %s (glibc %s) is %s', (platform, arch, glibc, key) => {
    expect(platformKey(platform, arch, glibc)).toBe(key);
  });
});

describe('installedPackages', () => {
  it('runs WebAssembly with this Node.js and the runner next to the module', () => {
    expect(wasiRunner('file:///tolva/src/runtime/tools/packages.ts')).toBe(
      '/tolva/src/runtime/tools/wasi-run.ts',
    );
    expect(wasiRunner('file:///tolva/dist/tolva.js')).toBe('/tolva/dist/wasi-run.js');
    expect(installedPackages().wasi.command).toBe(process.execPath);
  });

  it('finds packages tolva depends on and nothing else', () => {
    const packages = installedPackages();
    expect(packages.locate('esbuild')).toMatch(/esbuild$/);
    expect(packages.locate('@tolva/metrics-not-a-package')).toBeUndefined();
  });
});
