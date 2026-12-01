import { describe, expect, it } from 'vitest';
import { runCheck, type ToolSource } from '@tolva/core';
import { fedModule, memoryFs, noFacts, toolsOf } from '@tolva/core/testing';
import {
  cleanMacheteOutput,
  macheteOutput,
  recordedCargoManifests,
} from './cargo-machete.fixtures.ts';
import { parseMacheteJson } from './cargo-machete.ts';
import { rust } from './index.ts';

const unused = fedModule('unused', 'unused/dependency', rust);

async function check(tools: ToolSource, languages = ['rust']) {
  return runCheck({
    modules: [unused],
    fs: memoryFs(recordedCargoManifests),
    facts: { ...noFacts, languages, packageManagers: ['cargo'] },
    ecosystems: [rust],
    tools,
  });
}

const items = (report: Awaited<ReturnType<typeof check>>) =>
  report.aspects
    .flatMap((a) => a.indicators.flatMap((i) => i.signals.map((s) => s.value)))
    .toSorted((a, b) => String(a.name).localeCompare(String(b.name)));

describe('cargo-machete fed to the unused module', () => {
  it('feeds unused crates with their lines, without an opt-in', async () => {
    const report = await check(toolsOf({ 'cargo-machete': macheteOutput }));
    expect(report.modules).toEqual([{ id: 'unused', status: 'ran' }]);
    const crate = (name: string, path: string, line: number) =>
      ({ kind: 'dependency', path, name, line }) as const;
    expect(items(report)).toEqual([
      crate('chrono', 'crates/app/Cargo.toml', 16),
      crate('log', 'crates/app/Cargo.toml', 8),
      crate('regex', 'crates/core/Cargo.toml', 7),
      crate('serde', 'crates/app/Cargo.toml', 9),
      crate('tokio', 'crates/app/Cargo.toml', 10),
    ]);
  });

  it('feeds nothing for a crate whose dependencies are all used', async () => {
    expect(items(await check(toolsOf({ 'cargo-machete': cleanMacheteOutput })))).toEqual([]);
  });

  it('is skipped with the reason when cargo-machete is missing', async () => {
    const report = await check(toolsOf({}));
    expect(report.modules[0]?.reason).toBe('cargo-machete 0.10.1 is not installed');
  });

  it('is skipped when cargo-machete fails', async () => {
    const tools: ToolSource = {
      missing: async () => undefined,
      run: async () => ({ exitCode: 2, stdout: '', files: new Map() }),
    };
    expect((await check(tools)).modules[0]?.reason).toBe(
      'cargo-machete failed: cargo-machete exited with 2',
    );
  });

  it('does not apply outside Rust', async () => {
    const report = await check(toolsOf({ 'cargo-machete': macheteOutput }), ['go']);
    expect(report.modules[0]?.reason).toBe('not applicable');
  });
});

describe('parseMacheteJson', () => {
  it('reads the recorded output into dependency items by manifest', () => {
    expect(parseMacheteJson(macheteOutput).map((item) => [item.path, item.name])).toEqual([
      ['crates/core/Cargo.toml', 'regex'],
      ['crates/app/Cargo.toml', 'chrono'],
      ['crates/app/Cargo.toml', 'log'],
      ['crates/app/Cargo.toml', 'serde'],
      ['crates/app/Cargo.toml', 'tokio'],
    ]);
  });

  it('reads the clean output as nothing', () => {
    expect(parseMacheteJson(cleanMacheteOutput)).toEqual([]);
  });
});
