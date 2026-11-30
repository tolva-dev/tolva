import { describe, expect, it } from 'vitest';
import { runCheck } from './check.ts';
import { moduleTools, optionalTools } from './requirements.ts';
import { memoryFs } from '../contracts/fs.fixtures.ts';
import {
  outputIfRan,
  outputOf,
  type Module,
  type Provider,
  type Rule,
} from '../contracts/module.ts';
import type { ToolRequirement, ToolSource } from '../contracts/plugin.ts';
import type { Signal } from './signal.ts';

const fs = memoryFs({});
const tool = (name: string): ToolRequirement => ({
  name,
  version: '1.0.0',
  launcher: 'binary',
  run: [],
});
const [jsTool, rustTool] = [tool('js-scan'), tool('rust-scan')];

const provider = (
  id: string,
  language: string,
  requires: NonNullable<Provider['requires']>,
): Provider<string[]> => ({
  id,
  appliesTo: (facts) => facts.languages.includes(language),
  requires,
  run: async () => [`${id} finding`],
});
const js = provider('js', 'javascript', { tools: [jsTool], optIn: 'runConfigs' });
const rust = provider('rust', 'rust', { tools: [rustTool] });

const rule = (id: string, read: (input: Parameters<Rule['detect']>[0]) => string[]): Rule => ({
  id,
  summary: id,
  aspect: 'maintainability',
  severity: 'low',
  uses: id === 'scan/js-only' ? ['js'] : ['js', 'rust'],
  detect: (input) => read(input).map((message) => signal(id, message)),
});
const both = rule('scan/both', (input) => [js, rust].flatMap((p) => outputIfRan(input, p) ?? []));
const jsOnly = rule('scan/js-only', (input) => outputOf(input, js));

const scan: Module = {
  id: 'scan',
  summary: 'Scan',
  appliesTo: () => true,
  providers: [js, rust],
  rules: [both, jsOnly],
};

function toolsWithout(...missing: string[]): ToolSource {
  return {
    missing: async (t) => (missing.includes(t.name) ? `${t.name} is not installed` : undefined),
    run: async () => ({ exitCode: 0, stdout: '', files: new Map() }),
  };
}

async function check(languages: string[], tools: ToolSource, config: unknown = {}) {
  const facts = { languages, packageManagers: [], testRunners: [], ci: [] };
  const report = await runCheck({ modules: [scan], fs, facts, tools, config: { scan: config } });
  const signals = report.aspects.flatMap((a) =>
    a.indicators.flatMap((i) => i.signals.map((s) => `${s.rule}: ${s.message}`)),
  );
  return { status: report.modules[0], signals: signals.toSorted() };
}

describe('runCheck with provider requirements', () => {
  it('runs the providers that apply and leaves the others out without a reason', async () => {
    expect(await check(['rust'], toolsWithout())).toEqual({
      status: { id: 'scan', status: 'ran' },
      signals: ['scan/both: rust finding'],
    });
  });

  it('runs the rest of the module when a provider lacks its opt-in', async () => {
    expect(await check(['javascript', 'rust'], toolsWithout())).toEqual({
      status: {
        id: 'scan',
        status: 'ran',
        skippedProviders: [
          { id: 'js', reason: 'opt-in: set modules.scan.runConfigs: true to run it' },
        ],
      },
      signals: ['scan/both: rust finding'],
    });
  });

  it('runs every provider once their requirements are met', async () => {
    const result = await check(['javascript', 'rust'], toolsWithout(), { runConfigs: true });
    expect(result.signals).toEqual([
      'scan/both: js finding',
      'scan/both: rust finding',
      'scan/js-only: js finding',
    ]);
  });

  it.each([
    [['rust'], toolsWithout('rust-scan'), 'rust-scan is not installed'],
    [
      ['javascript', 'rust'],
      toolsWithout('rust-scan'),
      'opt-in: set modules.scan.runConfigs: true to run it; rust-scan is not installed',
    ],
    [['go'], toolsWithout(), 'not applicable'],
  ])('skips the module when no provider can run (%o)', async (languages, tools, reason) => {
    expect((await check(languages, tools)).status).toEqual({
      id: 'scan',
      status: 'skipped',
      reason,
    });
  });
});

describe('runCheck with a provider that throws', () => {
  const crashing = (base: Provider<string[]>): Provider<string[]> => ({
    ...base,
    run: async () => {
      throw new Error(`${base.id} crashed`);
    },
  });
  const plain = (id: string): Provider<string[]> => ({ id, run: async () => [`${id} finding`] });
  const [solid, flaky] = [plain('solid'), plain('flaky')];
  const reading = (id: string, providers: Provider<string[]>[]): Rule => ({
    ...rule(id, (input) => providers.flatMap((p) => outputIfRan(input, p) ?? [])),
    uses: providers.map((p) => p.id),
  });
  const mixed = (providers: Provider<string[]>[]): Module => ({
    id: 'scan',
    summary: 'Scan',
    appliesTo: () => true,
    providers,
    rules: [reading('scan/solid', [solid]), reading('scan/both', [solid, flaky])],
  });

  async function run(providers: Provider<string[]>[]) {
    const facts = { languages: [], packageManagers: [], testRunners: [], ci: [] };
    const report = await runCheck({ modules: [mixed(providers)], fs, facts });
    const rules = report.aspects.flatMap((a) => a.indicators.map((i) => i.id));
    return { status: report.modules[0], rules: rules.toSorted() };
  }

  it('skips only the failing provider and the rules that read it', async () => {
    expect(await run([solid, crashing(flaky)])).toEqual({
      status: {
        id: 'scan',
        status: 'ran',
        skippedProviders: [{ id: 'flaky', reason: 'failed: flaky crashed' }],
      },
      rules: ['scan/solid'],
    });
  });

  it('skips the module when every provider it ran throws', async () => {
    expect(await run([crashing(solid), crashing(flaky)])).toEqual({
      status: {
        id: 'scan',
        status: 'skipped',
        reason: 'solid failed: solid crashed; flaky failed: flaky crashed',
      },
      rules: [],
    });
  });
});

describe('moduleTools', () => {
  const here = (languages: string[], config: unknown = {}) => ({
    facts: { languages, packageManagers: [], testRunners: [], ci: [] },
    ecosystems: [],
    config,
  });

  it.each([
    [here(['rust']), [rustTool]],
    [here(['javascript', 'rust']), [rustTool]],
    [here(['javascript', 'rust'], { runConfigs: true }), [jsTool, rustTool]],
  ])('lists the tools of applicable, opted-in providers', (input, tools) => {
    expect(moduleTools(scan, input)).toEqual(tools);
  });

  it.each([
    [here(['rust']), []],
    [here(['javascript', 'rust']), []],
    [here(['javascript', 'rust'], { runConfigs: true }), [jsTool, rustTool]],
  ])('marks a tool optional when another provider runs without it', (input, tools) => {
    expect(optionalTools(scan, input)).toEqual(tools);
  });
});

function signal(rule: string, message: string): Signal {
  return {
    rule,
    module: 'scan',
    severity: 'low',
    target: { kind: 'file', id: message },
    location: null,
    message,
    value: {},
    fingerprint: `${rule}:${message}`,
    fixable: 'none',
  };
}
