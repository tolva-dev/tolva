import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ToolRequirement, ToolSource } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { writeFiles } from '../../../runtime/git/git.fixtures.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { checksumChecks } from './checksum-checks.ts';
import { doctorCommand } from './index.ts';

/** The engine's pin, as the doctor asked about it. */
let version = '';

/** A WebAssembly-only install: everything runs but the engine's history. */
const wasmOnly: ToolSource = {
  missing: async (tool) => {
    if (tool.name === 'tolva-metrics') version = tool.version;
    return tool.feature === undefined
      ? undefined
      : `${tool.name} ${tool.version} is not installed for this platform and has no WebAssembly build`;
  },
  run: async () => ({ exitCode: 0, stdout: '', files: new Map() }),
};

async function checksOn(tools: ToolSource) {
  const root = await mkdtemp(join(tmpdir(), 'tolva-doctor-'));
  await writeFiles(root, { 'package.json': '{}' });
  const probe = async () => ({ check: { id: 'identity', status: 'ok' as const, detail: '-' } });
  const io = fakeIo({}, { cwd: root, system: { ...fakeIo().system, tools: () => tools } });
  await run(['repo:doctor', '--json'], [doctorCommand(probe)], io);
  return JSON.parse(io.out[0] as string).result.checks as { id: string; detail: string }[];
}

describe('repo:doctor on a WebAssembly-only install', () => {
  it('states on the engine line that hotspots (history) are unavailable', async () => {
    const checks = await checksOn(wasmOnly);
    const engine = checks.find((check) => check.detail.startsWith('tolva-metrics'));
    expect(engine).toEqual({
      id: 'tool',
      status: 'warning',
      detail: `tolva-metrics ${version} for metrics, complexity, duplicates, architecture, smells, docs; hotspots (history) unavailable: tolva-metrics ${version} is not installed for this platform and has no WebAssembly build`,
      fix: `Install tolva-metrics ${version} on the PATH or as this platform's package`,
    });
  });

  it('says a development build checks the checksums the packages declare', async () => {
    const checks = await checksOn(wasmOnly);
    expect(checks.filter((check) => check.id === 'prebuilt')).toEqual([
      {
        id: 'prebuilt',
        status: 'ok',
        detail: `tolva-metrics ${version} packages: no checksums embedded (development build); each is checked against the SHA-256 it declares, then the PATH and the WebAssembly build are tried`,
      },
    ]);
  });
});

describe('checksumChecks', () => {
  it('says a release build checks the embedded checksums, for tools with packages only', () => {
    const lizard: ToolRequirement = { name: 'lizard', version: '1.0.0', launcher: 'uvx', run: [] };
    const engine = { ...lizard, name: 'engine', version: '0.5.0', prebuilt: { platforms: {} } };
    expect(checksumChecks([engine, lizard], { '0.5.0': {} })).toEqual([
      {
        id: 'prebuilt',
        status: 'ok',
        detail: 'engine 0.5.0 packages are checked against the SHA-256 embedded at release',
      },
    ]);
  });
});
