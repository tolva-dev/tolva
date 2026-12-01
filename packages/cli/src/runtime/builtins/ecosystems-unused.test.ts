import { runCheck, type Module, type Signal, type ToolSource } from '@tolva/core';
import { noFacts, toolsOf } from '@tolva/core/testing';
import { describe, expect, it } from 'vitest';
import { memoryFs } from '../cli/io.fixtures.ts';
import {
  knipOutput,
  recordedManifest,
} from '../../../../plugins/ecosystems/javascript/src/knip/knip.fixtures.ts';
import {
  macheteOutput,
  recordedCargoManifests,
} from '../../../../plugins/ecosystems/rust/src/cargo-machete.fixtures.ts';
import { builtins } from './index.ts';

const unused = builtins.modules.find((module) => module.id === 'unused') as Module;
const files = { ...recordedCargoManifests, 'package.json': recordedManifest };

async function check(tools: ToolSource, languages = ['typescript', 'rust']) {
  return runCheck({
    modules: [unused],
    fs: memoryFs(files),
    facts: { ...noFacts, languages, packageManagers: ['pnpm', 'cargo'] },
    ecosystems: builtins.ecosystems,
    tools,
  });
}

const signalsOf = (report: Awaited<ReturnType<typeof check>>) =>
  report.aspects.flatMap((a) => a.indicators.flatMap((i) => i.signals));

describe('unused module over the built-in ecosystems', () => {
  it('reports what knip and cargo-machete find, with the fingerprints it had in the check plugin', async () => {
    const report = await check(toolsOf({ knip: knipOutput, 'cargo-machete': macheteOutput }));
    expect(report.modules).toEqual([{ id: 'unused', status: 'ran' }]);
    const found = signalsOf(report).map((s) => [
      s.rule,
      s.fingerprint,
      s.message,
      s.location?.startLine ?? null,
      s.fixable,
    ]);
    expect(found.toSorted()).toEqual([
      [
        'unused/dependency',
        '066344bbc9af58d0',
        'tokio in dependencies of crates/app/Cargo.toml is unused',
        10,
        'deterministic',
      ],
      [
        'unused/dependency',
        '1422b9c7f83dca8b',
        'serde in dependencies of crates/app/Cargo.toml is unused',
        9,
        'deterministic',
      ],
      [
        'unused/dependency',
        '49d1848e24379060',
        'left-pad in dependencies of package.json is unused',
        6,
        'deterministic',
      ],
      [
        'unused/dependency',
        '5c05c2fa3adc635e',
        'regex in dependencies of crates/core/Cargo.toml is unused',
        7,
        'deterministic',
      ],
      [
        'unused/dependency',
        '68cea82bfae8c715',
        'chrono in dependencies of crates/app/Cargo.toml is unused',
        16,
        'deterministic',
      ],
      [
        'unused/dependency',
        '79c960715ea86309',
        'log in dependencies of crates/app/Cargo.toml is unused',
        8,
        'deterministic',
      ],
      [
        'unused/dev-dependency',
        'a0ca822d925791d7',
        'chalk in devDependencies of package.json is unused',
        7,
        'deterministic',
      ],
      ['unused/export', '8e07e52cd296e08d', 'unusedHelper is exported but not used', 2, 'agent'],
      ['unused/export', 'c4fee8edde61fc25', 'type Unused is exported but not used', 3, 'agent'],
      ['unused/file', '9dc7a9d47d6c1dee', 'src/orphan.ts is not used', null, 'agent'],
    ]);
  });

  it('runs cargo-machete while knip is missing in a mixed repository', async () => {
    const report = await check(toolsOf({ 'cargo-machete': macheteOutput }));
    expect(report.modules[0]?.skippedProviders).toEqual([
      { id: 'knip', reason: 'knip 6.49.0 is not installed' },
    ]);
    expect(signalsOf(report).map((s) => s.rule)).toEqual(Array(5).fill('unused/dependency'));
  });

  it('is not applicable outside JavaScript, TypeScript, and Rust', async () => {
    const report = await check(toolsOf({}), ['python']);
    expect(report.modules).toEqual([{ id: 'unused', status: 'skipped', reason: 'not applicable' }]);
  });

  it('reads knip ignores only with the opt-in', () => {
    expect(unused.ignoreFiles?.map((file) => [file.tool, file.optIn])).toEqual([
      ['knip', 'runRepositoryConfigs'],
    ]);
  });
});

describe('unused dependency fix over the built-in ecosystems', () => {
  const fix = (manifest: string, name: string, packageManagers: string[]) =>
    unused.rules
      .find((rule) => rule.id === 'unused/dependency')
      ?.fix?.({ value: { name, field: 'dependencies', manifest } } as unknown as Signal, {
        fs: memoryFs(files),
        facts: { ...noFacts, packageManagers },
        ecosystems: builtins.ecosystems,
      });

  it('removes the crate from Cargo.toml, then syncs Cargo.lock', async () => {
    const content = recordedCargoManifests['crates/core/Cargo.toml'].replace('regex = "1"\n', '');
    const [edit, ...commands] = (await fix('crates/core/Cargo.toml', 'regex', ['cargo'])) ?? [];
    expect(edit).toEqual({ path: 'crates/core/Cargo.toml', content });
    expect(commands.map((step) => 'command' in step && step.command)).toEqual(['cargo']);
  });

  it('removes the package from package.json, then syncs pnpm-lock.yaml', async () => {
    const edited = JSON.parse(recordedManifest) as { dependencies: object };
    edited.dependencies = { zod: '4.0.0' };
    const [edit, ...commands] = (await fix('package.json', 'left-pad', ['pnpm'])) ?? [];
    expect(edit).toEqual({ path: 'package.json', content: `${JSON.stringify(edited, null, 2)}\n` });
    expect(commands.map((step) => 'command' in step && step.command)).toEqual(['pnpm']);
  });
});
