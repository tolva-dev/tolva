import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { writeFiles } from '../../../runtime/git/git.fixtures.ts';
import { commands } from '../../../registry.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { toolsOf } from '@tolva/core/testing';
import { doctorCommand } from './index.ts';

/** The tools the modules of every repository use: gitleaks (secrets), tolva-metrics (metrics). */
const everywhere = toolsOf({ gitleaks: '', 'tolva-metrics': '' });
const equipped = () => fakeIo({}, { system: { ...fakeIo().system, tools: () => everywhere } });

async function doctor(io = equipped()) {
  const code = await run(['repo:doctor', '--json'], commands, io);
  return { code, checks: JSON.parse(io.out[0] as string).result.checks };
}

describe('repo:doctor', () => {
  it('passes when everything is in place', async () => {
    const { code, checks } = await doctor();
    expect(code).toBe(0);
    expect(checks.map((check: { status: string }) => check.status)).toEqual(Array(9).fill('ok'));
    expect(checks.at(-1)).toEqual({
      id: 'identity',
      status: 'ok',
      detail: 'no origin on a known forge',
    });
  });

  it('reports an old Node.js and a missing git', async () => {
    const system = { ...fakeIo().system, nodeVersion: '22.1.0', commandExists: () => false };
    const { code, checks } = await doctor(fakeIo({}, { system }));
    expect(code).toBe(1);
    expect(checks.slice(0, 2).map((check: { fix: string }) => check.fix)).toEqual([
      'Install Node.js 24 or later',
      'Install git',
    ]);
  });

  it('reports configuration issues instead of failing', async () => {
    const { code, checks } = await doctor(fakeIo({ '/work/.tolva/config.yml': 'nope: 1' }));
    expect(code).toBe(1);
    expect(checks[2].detail).toContain('/work/.tolva/config.yml');
  });

  it('warns about a deprecated top-level forge section without failing', async () => {
    const owner = 'github:\n  app: { id: 1, privateKeyPath: /k.pem }\n';
    const io = fakeIo(
      { '/home/user/.config/tolva/config.yml': owner },
      { system: { ...fakeIo().system, tools: () => everywhere } },
    );
    const { code, checks } = await doctor(io);
    expect(code).toBe(0);
    expect(checks[3]).toEqual({
      id: 'config',
      status: 'warning',
      detail: 'owner config: the top-level github: section is deprecated',
      fix: 'Move it under forges.github, or run operate:app again',
    });
  });

  it('renders one line per check', async () => {
    const io = equipped();
    await run(['repo:doctor'], commands, io);
    expect(io.out[0]?.split('\n')).toHaveLength(9);
  });

  it('lists the tools deterministic fixes run, warning about missing ones', async () => {
    const root = await mkdtemp(join(tmpdir(), 'tolva-doctor-'));
    await writeFiles(root, { 'package.json': '{}', 'pnpm-lock.yaml': '', 'Cargo.lock': '' });
    const system = {
      ...fakeIo().system,
      nodeVersion: '26.8.2',
      commandExists: (name: string) => name !== 'cargo',
    };
    const { code, checks } = await doctor(fakeIo({}, { cwd: root, system }));
    expect(code).toBe(0);
    expect(checks.filter((c: { id: string }) => c.id === 'fix-tool')).toEqual([
      { id: 'fix-tool', status: 'ok', detail: 'pnpm found for pnpm fixes' },
      {
        id: 'fix-tool',
        status: 'warning',
        detail: 'cargo not found; cargo fixes are skipped',
        fix: 'Install cargo',
      },
    ]);
  });

  it('lists the tools modules require, warning about missing ones', async () => {
    const root = await mkdtemp(join(tmpdir(), 'tolva-doctor-'));
    await writeFiles(root, { 'package.json': '{}' });
    const probe = async () => ({ check: { id: 'identity', status: 'ok' as const, detail: '-' } });
    const command = doctorCommand(probe);
    const system = { ...fakeIo().system, tools: () => toolsOf({}) };
    const io = fakeIo({}, { cwd: root, system });
    expect(await run(['repo:doctor', '--json'], [command], io)).toBe(0);
    const checks = JSON.parse(io.out[0] as string).result.checks;
    expect(checks.filter((c: { id: string }) => c.id === 'tool')).toEqual([
      {
        id: 'tool',
        status: 'warning',
        detail:
          'tolva-metrics 0.12.0 is not installed; architecture, smells skipped; optional: metrics, docs runs without it; complexity is skipped: it needs one of tolva-metrics 0.12.0, lizard 1.26.1; duplicates is skipped: it needs one of tolva-metrics 0.12.0, jscpd 5.4.3',
        fix: 'Install tolva-metrics 0.12.0',
      },
      {
        id: 'tool',
        status: 'warning',
        detail:
          'lizard 1.26.1 is not installed; complexity is skipped: it needs one of tolva-metrics 0.12.0, lizard 1.26.1',
        fix: 'Install lizard 1.26.1',
      },
      {
        id: 'tool',
        status: 'warning',
        detail:
          'jscpd 5.4.3 is not installed; duplicates is skipped: it needs one of tolva-metrics 0.12.0, jscpd 5.4.3',
        fix: 'Install jscpd 5.4.3',
      },
      {
        id: 'tool',
        status: 'warning',
        detail: 'knip 6.49.0 is not installed; unused skipped',
        fix: 'Install knip 6.49.0',
      },
      {
        id: 'tool',
        status: 'warning',
        detail: 'gitleaks 8.30.1 is not installed; optional: secrets runs without it',
        fix: 'Install gitleaks 8.30.1',
      },
      {
        id: 'tool',
        status: 'warning',
        detail: 'osv-scanner 2.7.1 is not installed; vulnerabilities skipped',
        fix: 'Install osv-scanner 2.7.1',
      },
    ]);
  });

  it('recommends shellcheck where there are shell scripts, and no lizard or osv-scanner', async () => {
    const root = await mkdtemp(join(tmpdir(), 'tolva-doctor-'));
    await writeFiles(root, { 'bin/setup': '#!/bin/sh\necho\n' });
    const probe = async () => ({ check: { id: 'identity', status: 'ok' as const, detail: '-' } });
    const system = {
      ...fakeIo().system,
      tools: () => toolsOf({ gitleaks: '', jscpd: '', 'tolva-metrics': '' }),
    };
    const io = fakeIo({}, { cwd: root, system });
    await run(['repo:doctor', '--json'], [doctorCommand(probe)], io);
    const checks = JSON.parse(io.out[0] as string).result.checks;
    expect(checks.filter((c: { status: string }) => c.status === 'warning')).toEqual([
      {
        id: 'tool',
        status: 'warning',
        detail: 'shellcheck 0.11.0 is not installed; shell skipped',
        fix: 'Install shellcheck 0.11.0',
      },
    ]);
  });

  it.each([
    ['', 'at most 60s per run'],
    ['tools:\n  registryBudgetSeconds: 20\n', 'at most 20s per run'],
    [
      'tools:\n  registryLookups: false\n',
      'off (tools.registryLookups: false in the owner config); deps/libyear is not measured',
    ],
  ])('says whether registry lookups run with owner config %j', async (owner, detail) => {
    const io = fakeIo(
      { '/home/user/.config/tolva/config.yml': owner },
      { system: { ...fakeIo().system, tools: () => everywhere } },
    );
    const { checks } = await doctor(io);
    const registries = checks.find((c: { id: string }) => c.id === 'registries');
    expect(registries.detail).toContain(detail);
  });

  it('reports purpose issues', async () => {
    const root = await mkdtemp(join(tmpdir(), 'tolva-doctor-'));
    await writeFiles(root, { '.tolva/purpose.md': '# Purpose\n\n## Qualities\n\n- speed: high\n' });
    const { code, checks } = await doctor(fakeIo({}, { cwd: root }));
    expect(code).toBe(1);
    expect(
      checks
        .filter((c: { id: string }) => c.id === 'purpose')
        .map((c: { detail: string }) => c.detail),
    ).toContain('.tolva/purpose.md: unknown quality "speed"');
  });
});
