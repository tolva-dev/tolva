import { apiSurfaceTool, type Ecosystem, type Module, type ToolSource } from '@tolva/core';
import { toolsOf } from '@tolva/core/testing';
import { describe, expect, it } from 'vitest';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { repositoryWithRemote, writeFiles } from '../../../runtime/git/git.fixtures.ts';
import { entryPath, entryText } from '../../../runtime/measure/bundle-entries.ts';
import { bundleOfFiles } from '../../../runtime/measure/bundle.ts';
import { apiOutcome } from './api.ts';

const engine: Module = {
  ...{ id: 'm', summary: 'm', appliesTo: () => true, rules: [] },
  providers: [{ id: 'p', requires: { tools: [apiSurfaceTool] }, run: async () => [] }],
};
const signature = (params: string[]) => ({
  ...{ name: 'f', kind: 'function', line: 2, exported: true },
  params: params.map((name) => ({ name, optional: false, rest: false })),
});
const report = (params: string[]) =>
  JSON.stringify({
    schema: 1,
    files: [{ path: 'src/a.ts', language: 'typescript', signatures: [signature(params)] }],
  });

function contextWith(byRevision: Record<string, ToolSource>, cwd = '/repo'): CommandContext {
  const tools = (_: CommandContext, __: string, revision?: string) =>
    byRevision[revision ?? ''] ?? toolsOf({});
  return { cwd, system: { tools } } as unknown as CommandContext;
}

const revisions = { base: 'b', head: 'h' };
const sources = (modules: Module[], entries = ['src/a.ts']) => ({
  modules,
  ecosystems: [],
  entries,
});
const engineAt = (base: string[], head: string[]) => ({
  b: toolsOf({ 'tolva-metrics': report(base) }),
  h: toolsOf({ 'tolva-metrics': report(head) }),
});

describe('apiOutcome', () => {
  it('compares the exported API of the base and the head', async () => {
    const ctx = contextWith(engineAt([], ['a']));
    expect(await apiOutcome(ctx, revisions, sources([engine]))).toEqual({
      status: 'measured',
      changes: [
        {
          ...{ kind: 'signature', path: 'src/a.ts', name: 'f', line: 2 },
          detail: 'requires 1 parameters, was 0',
          public: true,
        },
      ],
    });
  });

  it('marks a change outside the configured entries internal', async () => {
    const outcome = await apiOutcome(
      contextWith(engineAt([], ['a'])),
      revisions,
      sources([engine], []),
    );
    expect(outcome.changes.map((change) => change.public)).toEqual([false]);
  });

  it('takes the entries of the ecosystems at each revision without configured ones', async () => {
    const { root, git } = await repositoryWithRemote({ 'src/a.ts': 'export function f() {}\n' });
    const base = git('rev-parse', 'HEAD');
    await writeFiles(root, { 'src/b.ts': 'export function g() {}\n' });
    git('add', '.');
    git('commit', '-qm', 'b');
    const head = git('rev-parse', 'HEAD');
    const ctx = contextWith(
      {
        [base]: toolsOf({ 'tolva-metrics': report([]) }),
        [head]: toolsOf({ 'tolva-metrics': report(['a']) }),
      },
      root,
    );
    const ecosystem: Ecosystem = { id: 'e', apiEntries: async (fs) => fs.glob('src/*.ts') };
    const outcome = await apiOutcome(
      ctx,
      { base, head },
      { modules: [engine], ecosystems: [ecosystem] },
    );
    expect(outcome.changes.map((change) => [change.kind, change.public])).toEqual([
      ['signature', true],
    ]);
  });

  it('leaves out and lists the files the engine could not measure at either tree', async () => {
    const partial = JSON.stringify({ schema: 1, files: [], unmeasured: ['src/a.ts'] });
    const ctx = contextWith({
      b: toolsOf({ 'tolva-metrics': report([]) }),
      h: toolsOf({ 'tolva-metrics': partial }),
    });
    expect(await apiOutcome(ctx, revisions, sources([engine]))).toEqual({
      status: 'measured',
      changes: [],
      unmeasured: ['src/a.ts'],
    });
  });

  it('skips where no active module reads the engine, or the engine is missing or fails', async () => {
    const missing = contextWith({ b: toolsOf({}), h: toolsOf({}) });
    const broken = contextWith({
      b: toolsOf({ 'tolva-metrics': '{"schema":9}' }),
      h: toolsOf({ 'tolva-metrics': report([]) }),
    });
    const reasons = await Promise.all([
      apiOutcome(missing, revisions, sources([])),
      apiOutcome(missing, revisions, sources([engine])),
      apiOutcome(broken, revisions, sources([engine])),
    ]);
    expect(reasons.map((outcome) => [outcome.status, outcome.reason])).toEqual([
      ['skipped', 'no active module reads tolva-metrics'],
      ['skipped', `tolva-metrics ${apiSurfaceTool.version} is not installed`],
      ['skipped', 'tolva-metrics api schema 9 is not 1'],
    ]);
  });

  it('reads the engine runs of both sides from their bundles where the engine is not installed', async () => {
    const { root, git } = await repositoryWithRemote({ 'src/a.ts': 'export function f() {}\n' });
    const base = git('rev-parse', 'HEAD');
    await writeFiles(root, { 'src/a.ts': 'export function f(a) {}\n' });
    git('commit', '-qam', 'a');
    const head = git('rev-parse', 'HEAD');
    const bundleAt = (commit: string, params: string[]) => {
      const tree = git('rev-parse', `${commit}^{tree}`);
      const output = { exitCode: 0, stdout: report(params), files: new Map() };
      const manifest = {
        version: 1,
        tolva: '0',
        commit,
        tree,
        dirty: false,
        producers: [],
        artifacts: [],
      };
      const run = { tool: apiSurfaceTool, output, durationMs: 1 };
      const files = new Map([
        ['tolva-measure.json', JSON.stringify(manifest)],
        [`tolva-tools/${entryPath(apiSurfaceTool)}`, entryText(run)],
      ]);
      return { bundle: Promise.resolve(bundleOfFiles(files)), trusted: true };
    };
    const bundles = { baseBundle: bundleAt(base, []), headBundle: bundleAt(head, ['a']) };
    const outcome = await apiOutcome(
      contextWith({}, root),
      { base, head },
      {
        ...sources([engine]),
        bundles,
      },
    );
    expect(outcome.status).toBe('measured');
    expect(outcome.changes.map((change) => change.detail)).toEqual([
      'requires 1 parameters, was 0',
    ]);
  });
});
