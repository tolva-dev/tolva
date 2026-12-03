import { apiSurfaceTool, type Module, type ToolSource } from '@tolva/core';
import { toolsOf } from '@tolva/core/testing';
import { describe, expect, it } from 'vitest';
import type { CommandContext } from '../../../runtime/cli/command.ts';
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

function contextWith(byRevision: Record<string, ToolSource>): CommandContext {
  const tools = (_: CommandContext, __: string, revision?: string) =>
    byRevision[revision ?? ''] ?? toolsOf({});
  return { cwd: '/repo', system: { tools } } as unknown as CommandContext;
}

const revisions = { base: 'b', head: 'h' };
const sources = (modules: Module[]) => ({ modules, ecosystems: [] });

describe('apiOutcome', () => {
  it('compares the exported API of the base and the head', async () => {
    const ctx = contextWith({
      b: toolsOf({ 'tolva-metrics': report([]) }),
      h: toolsOf({ 'tolva-metrics': report(['a']) }),
    });
    expect(await apiOutcome(ctx, revisions, sources([engine]))).toEqual({
      status: 'measured',
      changes: [
        {
          ...{ kind: 'signature', path: 'src/a.ts', name: 'f', line: 2 },
          detail: 'requires 1 parameters, was 0',
        },
      ],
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
});
