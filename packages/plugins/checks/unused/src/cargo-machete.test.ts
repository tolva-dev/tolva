import { describe, expect, it } from 'vitest';
import { runCheck, type Ecosystem, type Signal, type ToolSource } from '@tolva/core';
import { memoryFs, noFacts, toolsOf } from '@tolva/core/testing';
import {
  cleanMacheteOutput,
  macheteOutput,
  recordedCargoManifests,
} from './cargo-machete.fixtures.ts';
import { knipOutput } from './knip.fixtures.ts';
import { parseMacheteJson, unused, unusedDependency } from './index.ts';

const sync = { command: 'cargo', args: ['update', '--workspace'] };
const rust: Ecosystem = {
  id: 'rust',
  lockfiles: [{ path: 'Cargo.lock', packageManager: 'cargo' }],
  commands: [{ packageManager: 'cargo', tool: 'cargo', syncLockfile: () => [sync] }],
};
const facts = { ...noFacts, languages: ['rust'], packageManagers: ['cargo'] };

async function check(tools: ToolSource, languages = ['rust'], config: unknown = {}) {
  return runCheck({
    modules: [unused],
    fs: memoryFs(recordedCargoManifests),
    facts: { ...facts, languages },
    ecosystems: [rust],
    tools,
    config: { unused: config },
  });
}

const signals = (report: Awaited<ReturnType<typeof check>>) =>
  report.aspects.flatMap((a) =>
    a.indicators.flatMap((i) =>
      i.signals.map((s) => [s.rule, s.message, s.location?.startLine, s.fixable]),
    ),
  );

describe('unused module on Rust', () => {
  it('reports unused crates from recorded cargo-machete output without an opt-in', async () => {
    const report = await check(toolsOf({ 'cargo-machete': macheteOutput }));
    expect(report.modules).toEqual([{ id: 'unused', status: 'ran' }]);
    const of = (name: string, path: string) => `${name} in dependencies of ${path} is unused`;
    expect(signals(report)).toEqual([
      ['unused/dependency', of('log', 'crates/app/Cargo.toml'), 8, 'deterministic'],
      ['unused/dependency', of('serde', 'crates/app/Cargo.toml'), 9, 'deterministic'],
      ['unused/dependency', of('tokio', 'crates/app/Cargo.toml'), 10, 'deterministic'],
      ['unused/dependency', of('chrono', 'crates/app/Cargo.toml'), 16, 'deterministic'],
      ['unused/dependency', of('regex', 'crates/core/Cargo.toml'), 7, 'deterministic'],
    ]);
  });

  it('reports nothing for a crate whose dependencies are all used', async () => {
    const report = await check(toolsOf({ 'cargo-machete': cleanMacheteOutput }));
    expect(signals(report)).toEqual([]);
  });

  it('runs cargo-machete and knip without an opt-in in a mixed repository', async () => {
    const tools = toolsOf({ 'cargo-machete': macheteOutput, knip: knipOutput });
    const report = await check(tools, ['rust', 'typescript']);
    expect(report.modules).toEqual([{ id: 'unused', status: 'ran' }]);
    expect(signals(report)).toHaveLength(10);
  });

  it('runs cargo-machete while knip is missing in a mixed repository', async () => {
    const report = await check(toolsOf({ 'cargo-machete': macheteOutput }), ['rust', 'typescript']);
    expect(report.modules[0]?.skippedProviders).toEqual([
      { id: 'knip', reason: 'knip 6.49.0 is not installed' },
    ]);
    expect(signals(report)).toHaveLength(5);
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
});

describe('unused crate fix', () => {
  const signal = {
    value: { name: 'regex', field: 'dependencies', manifest: 'crates/core/Cargo.toml' },
  } as unknown as Signal;

  it('removes the crate line from Cargo.toml, then syncs Cargo.lock', async () => {
    const fs = memoryFs(recordedCargoManifests);
    const steps = await unusedDependency.fix?.(signal, { fs, facts, ecosystems: [rust] });
    const content = recordedCargoManifests['crates/core/Cargo.toml'].replace('regex = "1"\n', '');
    expect(steps).toEqual([{ path: 'crates/core/Cargo.toml', content }, sync]);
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
