import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { planFixes, runCheck, type Ecosystem, type ToolSource } from '@tolva/core';
import { memoryFs, noFacts, toolsOf } from '@tolva/core/testing';
import { vulnerabilities } from './index.ts';

const recorded = readFileSync(new URL('./osv-scan.fixtures.json', import.meta.url), 'utf8');
const facts = { ...noFacts, packageManagers: ['npm', 'cargo'] };
const updates = (packageManager: string) => ({
  packageManager,
  tool: packageManager,
  update: ({ name, to, directory }: { name: string; to: string; directory: string }) => [
    { command: packageManager, args: ['update', `${name}@${to}`, directory] },
  ],
});
const ecosystems: Ecosystem[] = [
  {
    id: 'toy',
    lockfiles: [
      { path: 'package-lock.json', packageManager: 'npm' },
      { path: 'Cargo.lock', packageManager: 'cargo' },
    ],
    commands: [updates('npm'), updates('cargo')],
  },
];

const goEcosystems: Ecosystem[] = [
  {
    id: 'go',
    markers: [{ file: 'go.mod', fact: 'packageManagers', value: 'gomod' }],
    commands: [
      {
        packageManager: 'gomod',
        tool: 'go',
        update: ({ name, to, directory }) =>
          name.includes('.') ? [{ command: 'go', args: ['get', `${name}@${to}`, directory] }] : [],
      },
    ],
  },
];
const goPackage = (name: string, version: string, fixed: string) => ({
  package: { name, version, ecosystem: 'Go' },
  groups: [{ ids: [`GO-${name}`], max_severity: '7.5' }],
  vulnerabilities: [
    { id: `GO-${name}`, affected: [{ package: { name }, ranges: [{ events: [{ fixed }] }] }] },
  ],
});
const goScan = JSON.stringify({
  results: [
    {
      source: { path: 'svc/go.mod' },
      packages: [
        goPackage('golang.org/x/net', '0.7.0', '0.7.1'),
        goPackage('stdlib', '1.22.1', '1.22.5'),
      ],
    },
  ],
});

async function check(tools: ToolSource, registered: Ecosystem[] = ecosystems) {
  return runCheck({
    modules: [vulnerabilities],
    fs: memoryFs({}),
    facts,
    ecosystems: registered,
    tools,
  });
}

const signalsIn = (report: Awaited<ReturnType<typeof check>>) =>
  report.aspects.flatMap((a) => a.indicators.flatMap((i) => i.signals));

describe('vulnerabilities module', () => {
  it('reports every advisory of every locked package in the recorded scan', async () => {
    const signals = signalsIn(await check(toolsOf({ 'osv-scanner': recorded })));
    expect(signals.map((s) => [s.location?.path, s.message, s.severity]).toSorted()).toEqual([
      [
        'crate/Cargo.lock',
        'smallvec@1.6.0 GHSA-43w2-9j62-hq99 (CVE-2021-25900): Buffer overflow in SmallVec::insert_many; fixed in 1.6.1',
        'high',
      ],
      [
        'web/package-lock.json',
        'lodash@4.17.20 GHSA-29mw-wpgm-hmr9 (CVE-2020-28500): Regular Expression Denial of Service (ReDoS) in lodash; fixed in 4.17.21',
        'medium',
      ],
      [
        'web/package-lock.json',
        'lodash@4.17.20 GHSA-35jh-r3h4-6jhm (CVE-2021-23337): Command Injection in lodash; fixed in 4.17.21',
        'high',
      ],
      [
        'web/package-lock.json',
        'lodash@4.17.20 GHSA-r5fr-rjxr-66jc (CVE-2026-4800): lodash vulnerable to Code Injection via `_.template` imports key names; fixed in 4.18.0',
        'high',
      ],
      [
        'web/package-lock.json',
        'lodash@4.17.20 GHSA-xxjr-mmjv-4gpg (CVE-2025-13465): Lodash has Prototype Pollution Vulnerability in `_.unset`, `_.omit`, and `_.pullAt` functions; fixed in 4.17.23',
        'medium',
      ],
      [
        'web/package-lock.json',
        'minimist@1.2.5 GHSA-xvch-5gv4-984h (CVE-2021-44906): Prototype Pollution in minimist; fixed in 1.2.6',
        'high',
      ],
    ]);
    expect(signals.every((s) => s.fixable === 'deterministic')).toBe(true);
  });

  it('updates each package once, to the version that fixes all its advisories', async () => {
    const signals = signalsIn(await check(toolsOf({ 'osv-scanner': recorded })));
    const plan = await planFixes([vulnerabilities], signals, {
      fs: memoryFs({}),
      facts,
      ecosystems,
    });
    expect(plan.commands.map(({ command, args }) => [command, ...args]).toSorted()).toEqual([
      ['cargo', 'update', 'smallvec@1.6.1', 'crate'],
      ['npm', 'update', 'lodash@4.18.0', 'web'],
      ['npm', 'update', 'minimist@1.2.6', 'web'],
    ]);
  });

  it('keys signals by lockfile, package, and advisory, not by the locked version', async () => {
    const bumped = recorded.replaceAll('"version": "4.17.20"', '"version": "4.17.21"');
    const before = signalsIn(await check(toolsOf({ 'osv-scanner': recorded })));
    const after = signalsIn(await check(toolsOf({ 'osv-scanner': bumped })));
    expect(after.map((s) => s.fingerprint).toSorted()).toEqual(
      before.map((s) => s.fingerprint).toSorted(),
    );
  });

  it('leaves signals to an agent without an update command for the lockfile', async () => {
    const signals = signalsIn(await check(toolsOf({ 'osv-scanner': recorded }), []));
    expect(new Set(signals.map((s) => s.fixable))).toEqual(new Set(['agent']));
  });

  it('finds the commands for go.mod through the marker that names its package manager', async () => {
    const signals = signalsIn(await check(toolsOf({ 'osv-scanner': goScan }), goEcosystems));
    const plan = await planFixes([vulnerabilities], signals, {
      fs: memoryFs({}),
      facts,
      ecosystems: goEcosystems,
    });
    expect(signals.map((s) => [s.target?.id, s.fixable]).toSorted()).toEqual([
      ['golang.org/x/net@0.7.0', 'deterministic'],
      ['stdlib@1.22.1', 'agent'],
    ]);
    expect(plan.commands.map(({ command, args }) => [command, ...args])).toEqual([
      ['go', 'get', 'golang.org/x/net@0.7.1', 'svc'],
    ]);
  });

  it('reports nothing when no lockfile is found', async () => {
    const empty = JSON.stringify({ results: [] });
    expect(signalsIn(await check(toolsOf({ 'osv-scanner': empty })))).toEqual([]);
  });

  it('is skipped when osv-scanner fails or is missing', async () => {
    const failing: ToolSource = {
      missing: async () => undefined,
      run: async () => ({ exitCode: 127, stdout: '', files: new Map() }),
    };
    expect((await check(failing)).modules[0]?.status).toBe('skipped');
    expect((await check(toolsOf({}))).modules).toEqual([
      { id: 'vulnerabilities', status: 'skipped', reason: 'osv-scanner 2.7.1 is not installed' },
    ]);
  });

  it('applies to repositories with a package manager or a language', () => {
    expect(vulnerabilities.appliesTo(facts)).toBe(true);
    expect(vulnerabilities.appliesTo({ ...noFacts, languages: ['go'] })).toBe(true);
    expect(vulnerabilities.appliesTo(noFacts)).toBe(false);
  });
});
