import { describe, expect, it } from 'vitest';
import { runCheck } from './check.ts';
import { memoryFs } from '../contracts/fs.fixtures.ts';
import { outputOf, type Module, type Provider, type Rule } from '../contracts/module.ts';
import type { ToolRequirement, ToolSource } from '../contracts/plugin.ts';

const facts = { languages: [], packageManagers: [], testRunners: [], ci: [] };
const fs = memoryFs({});
const toy: ToolRequirement = { name: 'toy', version: '1.2.3', launcher: 'binary', run: ['{root}'] };

const lines: Provider<string[]> = {
  id: 'toy',
  run: async ({ tools }) => (await tools.run(toy)).stdout.split('\n').filter(Boolean),
};

const rule: Rule = {
  id: 'toy/line',
  summary: 'Lines the toy printed',
  aspect: 'maintainability',
  severity: 'low',
  uses: ['toy'],
  detect: (input) =>
    outputOf(input, lines).map((line) => ({
      rule: 'toy/line',
      module: 'toy',
      severity: 'low',
      target: { kind: 'file', id: line },
      location: null,
      message: line,
      value: {},
      fingerprint: line,
      fixable: 'none',
    })),
};

const module: Module = {
  id: 'toy',
  summary: 'Toy',
  appliesTo: () => true,
  requires: { tools: [toy] },
  providers: [lines],
  rules: [rule],
};

function toolsOf(stdout: string | Error, missing?: string): ToolSource {
  return {
    missing: async () => missing,
    run: async () => {
      if (stdout instanceof Error) throw stdout;
      return { exitCode: 0, stdout, files: new Map() };
    },
  };
}

describe('runCheck with tools', () => {
  it('gives providers the tool source', async () => {
    const report = await runCheck({ modules: [module], fs, facts, tools: toolsOf('a\nb\n') });
    expect(report.modules).toEqual([{ id: 'toy', status: 'ran' }]);
    expect(report.aspects[0]?.indicators[0]?.value).toBe(2);
  });

  it.each([
    ['no tool runner', undefined],
    ['toy 1.2.3 is not installed', toolsOf('', 'toy 1.2.3 is not installed')],
  ])('skips the module with the reason %s', async (reason, tools) => {
    const report = await runCheck({ modules: [module], fs, facts, ...(tools && { tools }) });
    expect(report).toEqual({ aspects: [], modules: [{ id: 'toy', status: 'skipped', reason }] });
  });

  it('skips the module when its provider throws, without failing the check', async () => {
    const tools = toolsOf(new Error('toy 1.2.3 timed out after 5s'));
    const report = await runCheck({ modules: [module], fs, facts, tools });
    expect(report.modules).toEqual([
      { id: 'toy', status: 'skipped', reason: 'toy failed: toy 1.2.3 timed out after 5s' },
    ]);
  });

  it.each([
    [undefined, 'opt-in: set modules.toy.runConfigs: true to run it'],
    [{ runConfigs: 'yes' }, 'opt-in: set modules.toy.runConfigs: true to run it'],
  ])('skips a module that requires an opt-in its config %o does not give', async (toy, reason) => {
    const gated = { ...module, requires: { ...module.requires, optIn: 'runConfigs' } };
    const config = toy === undefined ? {} : { toy };
    const report = await runCheck({ modules: [gated], fs, facts, tools: toolsOf('a'), config });
    expect(report.modules).toEqual([{ id: 'toy', status: 'skipped', reason }]);
  });

  it('runs a module once its config gives the opt-in', async () => {
    const gated = { ...module, requires: { ...module.requires, optIn: 'runConfigs' } };
    const config = { toy: { runConfigs: true } };
    const report = await runCheck({ modules: [gated], fs, facts, tools: toolsOf('a'), config });
    expect(report.modules).toEqual([{ id: 'toy', status: 'ran' }]);
  });
});
