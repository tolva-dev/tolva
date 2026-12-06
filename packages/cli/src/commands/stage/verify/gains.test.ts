import { behaviorSurfaceTool, type Module, type ToolSource } from '@tolva/core';
import { toolsOf } from '@tolva/core/testing';
import { describe, expect, it } from 'vitest';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { gainsOutcome } from './gains.ts';

const engine: Module = {
  ...{ id: 'm', summary: 'm', appliesTo: () => true, rules: [] },
  providers: [{ id: 'p', requires: { tools: [behaviorSurfaceTool] }, run: async () => [] }],
};
const route = { kind: 'route', name: 'GET /users', framework: 'express', line: 4 };
const report = (routes: (typeof route)[], tests: string[], unmeasured: string[] = []) =>
  JSON.stringify({
    schema: 1,
    files: [
      { path: 'src/app.ts', language: 'typescript', entries: routes },
      {
        path: 'src/app.test.ts',
        language: 'typescript',
        tests: tests.map((name) => ({ name, line: 1 })),
      },
    ],
    unmeasured,
  });

function contextWith(byRevision: Record<string, ToolSource>): CommandContext {
  const tools = (_: CommandContext, __: string, revision?: string) =>
    byRevision[revision ?? ''] ?? toolsOf({});
  return { cwd: '/repo', system: { tools } } as unknown as CommandContext;
}

const revisions = { base: 'b', head: 'h' };
const sources = (modules: Module[]) => ({ modules, ecosystems: [] });

describe('gainsOutcome', () => {
  it('lists the entry points and tests the head adds and removes', async () => {
    const ctx = contextWith({
      b: toolsOf({ 'tolva-metrics': report([], ['old', 'kept']) }),
      h: toolsOf({ 'tolva-metrics': report([route], ['kept', 'new']) }),
    });
    expect(await gainsOutcome(ctx, revisions, sources([engine]))).toEqual({
      status: 'measured',
      added: [
        { kind: 'route', name: 'GET /users', path: 'src/app.ts', line: 4 },
        { kind: 'test', name: 'new', path: 'src/app.test.ts', line: 1 },
      ],
      removed: [{ kind: 'test', name: 'old', path: 'src/app.test.ts', line: 1 }],
    });
  });

  it('leaves out the files either side could not parse', async () => {
    const ctx = contextWith({
      b: toolsOf({ 'tolva-metrics': report([], []) }),
      h: toolsOf({ 'tolva-metrics': report([route], [], ['src/app.ts']) }),
    });
    const outcome = await gainsOutcome(ctx, revisions, sources([engine]));
    expect(outcome).toMatchObject({ added: [], unmeasured: ['src/app.ts'] });
  });

  it('skips where no active module reads the engine, or the engine is missing or fails', async () => {
    const missing = contextWith({ b: toolsOf({}), h: toolsOf({}) });
    const broken = contextWith({
      b: toolsOf({ 'tolva-metrics': '{"schema":9}' }),
      h: toolsOf({ 'tolva-metrics': report([], []) }),
    });
    const reasons = await Promise.all([
      gainsOutcome(missing, revisions, sources([])),
      gainsOutcome(missing, revisions, sources([engine])),
      gainsOutcome(broken, revisions, sources([engine])),
    ]);
    expect(reasons.map((outcome) => [outcome.status, outcome.reason])).toEqual([
      ['skipped', 'no active module reads tolva-metrics'],
      ['skipped', `tolva-metrics ${behaviorSurfaceTool.version} is not installed`],
      ['skipped', 'tolva-metrics behavior schema 9 is not 1'],
    ]);
  });
});
