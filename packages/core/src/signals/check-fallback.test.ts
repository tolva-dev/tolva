import { describe, expect, it } from 'vitest';
import { runCheck } from './check.ts';
import { memoryFs } from '../contracts/fs.fixtures.ts';
import { outputIfRan, type Module, type Provider } from '../contracts/module.ts';
import type { ToolRequirement, ToolSource } from '../contracts/plugin.ts';

const tool = (name: string): ToolRequirement => ({
  name,
  version: '1.0.0',
  launcher: 'binary',
  run: [],
});
const [engineTool, externalTool] = [tool('engine'), tool('external')];
const provider = (id: string, needs: ToolRequirement, fallbackFor?: string): Provider<string> => ({
  id,
  requires: { tools: [needs] },
  ...(fallbackFor && { fallbackFor }),
  run: async () => id,
});
const engine = provider('engine', engineTool);
const external = provider('external', externalTool, 'engine');

const measure: Module = {
  id: 'measure',
  summary: 'Measure',
  appliesTo: () => true,
  providers: [engine, external],
  rules: [
    {
      id: 'measure/value',
      summary: 'Value',
      aspect: 'maintainability',
      severity: 'low',
      uses: ['engine', 'external'],
      detect: () => [],
      metric: {
        direction: 'down',
        unit: 'ran',
        value: (input) => (outputIfRan(input, engine) ? 1 : outputIfRan(input, external) ? 2 : 0),
      },
    },
  ],
};

function toolsWithout(...missing: string[]): ToolSource {
  return {
    missing: async (t) => (missing.includes(t.name) ? `${t.name} is not installed` : undefined),
    run: async () => ({ exitCode: 0, stdout: '', files: new Map() }),
  };
}

async function check(tools: ToolSource) {
  const facts = { languages: [], packageManagers: [], testRunners: [], ci: [] };
  const report = await runCheck({ modules: [measure], fs: memoryFs({}), facts, tools });
  const value = report.aspects[0]?.indicators[0]?.value;
  return { status: report.modules[0], value };
}

describe('runCheck with a fallback provider', () => {
  it.each([[toolsWithout()], [toolsWithout('external')]])(
    'runs only the primary provider when it can run, without noting the fallback',
    async (tools) => {
      expect(await check(tools)).toEqual({
        status: { id: 'measure', status: 'ran' },
        value: 1,
      });
    },
  );

  it('runs the fallback when the primary cannot run', async () => {
    expect(await check(toolsWithout('engine'))).toEqual({
      status: {
        id: 'measure',
        status: 'ran',
        skippedProviders: [{ id: 'engine', reason: 'engine is not installed' }],
      },
      value: 2,
    });
  });

  it('skips the module when neither can run', async () => {
    expect((await check(toolsWithout('engine', 'external'))).status).toEqual({
      id: 'measure',
      status: 'skipped',
      reason: 'engine is not installed; external is not installed',
    });
  });
});
