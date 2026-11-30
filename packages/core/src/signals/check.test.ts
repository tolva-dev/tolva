import { describe, expect, it, vi } from 'vitest';
import { runCheck } from './check.ts';
import { fingerprint } from './fingerprint.ts';
import { memoryFs } from '../contracts/fs.fixtures.ts';
import { outputOf, type Module, type Provider, type Rule } from '../contracts/module.ts';
import type { Signal } from './signal.ts';

const facts = { languages: ['ruby'], packageManagers: [], testRunners: [], ci: [] };

const files: Provider<string[]> = { id: 'files', run: vi.fn(async ({ fs }) => fs.glob('**/*')) };

function signal(rule: string, path: string, line: number): Signal {
  return {
    rule,
    module: 'demo',
    severity: 'low',
    target: { kind: 'file', id: path },
    location: { path, startLine: line },
    message: path,
    value: {},
    fingerprint: fingerprint(rule, path),
    fixable: 'none',
  };
}

const todo: Rule = {
  id: 'demo/todo',
  summary: 'Files named todo',
  aspect: 'maintainability',
  severity: 'low',
  uses: ['files'],
  detect: (input) =>
    outputOf(input, files)
      .filter((path) => path.includes('todo'))
      .map((path, index) => signal('demo/todo', path, 10 - index)),
};

const secret: Rule = { ...todo, id: 'demo/secret', aspect: 'security', detect: () => [] };

const demo: Module = {
  id: 'demo',
  summary: 'Demo',
  appliesTo: (repo) => repo.languages.includes('ruby'),
  providers: [files],
  rules: [todo, secret],
};

const fs = memoryFs({ 'b/todo.rb': '', 'a/todo.rb': '', 'main.rb': '' });

describe('runCheck', () => {
  it('groups indicators by aspect in canonical order with sorted signals', async () => {
    const report = await runCheck({ modules: [demo, { ...demo, id: 'again' }], fs, facts });
    expect(report.aspects.map((aspect) => aspect.id)).toEqual(['security', 'maintainability']);
    const indicator = report.aspects[1]?.indicators[0];
    expect(indicator).toMatchObject({
      id: 'demo/todo',
      value: 2,
      tolerance: 3,
      target: 0,
      status: 'ok',
    });
    expect(indicator?.signals.map((s) => s.location?.path)).toEqual(['a/todo.rb', 'b/todo.rb']);
    expect(files.run).toHaveBeenCalledTimes(1);
  });

  it('applies weights and history', async () => {
    const history = new Map([['demo/todo', [0, 0]]]);
    const report = await runCheck({
      modules: [demo],
      fs,
      facts,
      history,
      weights: { maintainability: 'critical' },
    });
    expect(report.aspects[1]).toMatchObject({ weight: 'critical' });
    expect(report.aspects[1]?.indicators[0]).toMatchObject({
      best: 0,
      drawdown: 2,
      status: 'breach',
    });
  });

  it('selects modules or rules', async () => {
    const byRule = await runCheck({ modules: [demo], fs, facts, select: ['demo/secret'] });
    expect(byRule.aspects.map((aspect) => aspect.id)).toEqual(['security']);
    const none = await runCheck({ modules: [demo], fs, facts, select: ['other'] });
    expect(none.modules).toEqual([{ id: 'demo', status: 'skipped', reason: 'not selected' }]);
  });

  it('skips disabled and inapplicable modules', async () => {
    const disabled = await runCheck({ modules: [demo], fs, facts, config: { demo: false } });
    expect(disabled.modules[0]?.reason).toBe('disabled');
    const other = await runCheck({ modules: [demo], fs, facts: { ...facts, languages: [] } });
    expect(other).toEqual({
      aspects: [],
      modules: [{ id: 'demo', status: 'skipped', reason: 'not applicable' }],
    });
  });

  it("hands each provider its module's config section", async () => {
    const seen = vi.fn(async () => []);
    const module = { ...demo, providers: [{ id: 'files', run: seen }] };
    await runCheck({ modules: [module], fs, facts, config: { demo: { mode: 'safe' } } });
    expect(seen).toHaveBeenCalledWith(expect.objectContaining({ config: { mode: 'safe' } }));
  });

  it('fails loudly when a rule reads a provider that did not run', () => {
    const input = { outputs: new Map(), facts, ecosystems: [], config: undefined };
    expect(() => outputOf(input, files)).toThrow('provider files has not run');
  });
});
