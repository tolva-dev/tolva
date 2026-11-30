import { describe, expect, it } from 'vitest';
import { runCheck, type ToolRequirement, type ToolSource } from '@tolva/core';
import { memoryFs, noFacts, toolsOf } from '@tolva/core/testing';
import { hadolintOutput, recordedDockerfiles } from './hadolint.fixtures.ts';
import { container, parseHadolintJson } from './index.ts';

const facts = { ...noFacts, packageManagers: ['docker'] };

async function check(tools: ToolSource, files: Record<string, string> = recordedDockerfiles) {
  return runCheck({ modules: [container], fs: memoryFs(files), facts, tools });
}

const hadolintSignals = async (tools: ToolSource, files?: Record<string, string>) =>
  (await check(tools, files)).aspects
    .flatMap((a) => a.indicators.flatMap((i) => i.signals))
    .filter((s) => s.rule === 'container/hadolint');

function recording(runs: ToolRequirement[]): ToolSource {
  return {
    missing: async () => undefined,
    run: async (tool) => {
      runs.push(tool);
      return { exitCode: 0, stdout: '[]', files: new Map() };
    },
  };
}

describe('container module with hadolint', () => {
  it('reports recorded findings at their severity, leaving the built-in checks out', async () => {
    const signals = await hadolintSignals(toolsOf({ hadolint: hadolintOutput }));
    expect(signals.map((s) => [s.location?.startLine, s.value.code, s.severity])).toEqual([
      [2, 'DL3009', 'low'],
      [2, 'DL3015', 'low'],
      [2, 'DL3008', 'medium'],
      [3, 'DL3003', 'medium'],
      [5, 'DL4006', 'medium'],
      [6, 'DL3066', 'low'],
      [7, 'DL3025', 'medium'],
    ]);
    expect(signals[3]?.message).toBe('DL3003: Use WORKDIR to switch to a directory');
  });

  it('keeps fingerprints when lines move', async () => {
    const before = await hadolintSignals(toolsOf({ hadolint: hadolintOutput }));
    const shifted = `# build\n${recordedDockerfiles.Dockerfile}`;
    const moved = hadolintOutput.replaceAll(/"line":(\d+)/g, (_, n) => `"line":${Number(n) + 1}`);
    const files = { ...recordedDockerfiles, Dockerfile: shifted };
    const after = await hadolintSignals(toolsOf({ hadolint: moved }), files);
    expect(after.map((s) => s.fingerprint)).toEqual(before.map((s) => s.fingerprint));
  });

  it('passes every Dockerfile and the repository config to hadolint', async () => {
    const runs: ToolRequirement[] = [];
    await check(recording(runs), { ...recordedDockerfiles, '.hadolint.yaml': 'ignored: []\n' });
    expect(runs[0]?.run).toEqual([
      ...['-f', 'json', '--no-fail', '--no-color', '--config', '{root}/.hadolint.yaml'],
      ...['{root}/Dockerfile', '{root}/docker/Dockerfile.worker'],
    ]);
  });

  it('does not run hadolint without Docker', async () => {
    const runs: ToolRequirement[] = [];
    await runCheck({
      modules: [container],
      fs: memoryFs({}),
      facts: noFacts,
      tools: recording(runs),
    });
    expect(runs).toEqual([]);
  });

  it('runs the built-in rules alone when hadolint is missing', async () => {
    const report = await check(toolsOf({}));
    expect(report.modules[0]?.skippedProviders).toEqual([
      { id: 'hadolint', reason: 'hadolint 2.15.1 is not installed' },
    ]);
  });
});

describe('parseHadolintJson', () => {
  it('maps levels to severities', () => {
    const record = (level: string) =>
      `{"code":"DL1","column":1,"file":"Dockerfile","level":"${level}","line":1,"message":"m"}`;
    const text = `[${['error', 'warning', 'info', 'style'].map(record).join(',')}]`;
    expect(parseHadolintJson(text).map((f) => f.severity)).toEqual([
      'high',
      'medium',
      'low',
      'low',
    ]);
  });
});
