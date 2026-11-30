import { describe, expect, it } from 'vitest';
import { pluginIssues } from './validate.ts';

const fn = () => undefined;
const topic = (id: string) => ({
  id,
  options: [{ verb: 'ship' }],
  answeredBy: 'writers',
  default: { verb: 'wait' },
});

describe('pluginIssues', () => {
  it('needs a named plugin that contributes something', () => {
    expect(pluginIssues(undefined)).toEqual(['it does not export a plugin with a name']);
    expect(pluginIssues({ name: '', modules: [] })).toEqual([
      'it does not export a plugin with a name',
    ]);
    expect(pluginIssues({ name: 'p' })).toEqual([
      'p contributes nothing; give it modules or another part',
    ]);
  });

  it('accepts every category without modules', () => {
    const plugin = {
      name: 'p',
      forges: [{ id: 'gitlab', matches: fn, open: fn }],
      ci: [{ id: 'circleci', detect: fn }],
      agents: [{ id: 'gemini', command: 'gemini', create: fn }],
      reviewers: [{ id: 'bugbot', read: fn }],
      bots: [{ id: 'snyk', owns: fn }],
      ecosystems: [{ id: 'elixir' }],
      reports: [{ id: 'cobertura', artifact: 'tolva-coverage', sniff: fn, parse: fn }],
      events: [{ id: 'p:deploy', payload: { parse: fn } }],
      topics: [topic('p:release')],
      asks: [{ id: 'p:ask', topic: 'p:release', ask: fn }],
    };
    expect(pluginIssues(plugin)).toEqual([]);
  });

  it('names event kinds <plugin>:<kind>', () => {
    const events = [{ id: 'finding', payload: { parse: fn } }, { id: 'p:a' }];
    expect(pluginIssues({ name: 'p', events })).toEqual([
      'p event kind p:a needs id and payload',
      'p event kind finding is not named <plugin>:<kind>',
    ]);
  });

  it('names decision topics <plugin>:<topic> in marker-safe characters', () => {
    const topics = [topic('verdict'), topic('p:a/b'), { id: 'p:c', options: [] }];
    expect(pluginIssues({ name: 'p', topics })).toEqual([
      'p decision topic p:c needs id, options, answeredBy, and default',
      'p decision topic verdict is not named <plugin>:<topic>',
      'p decision topic p:a/b is not named <plugin>:<topic>',
    ]);
  });

  it.each([
    ['modules', { id: 'm' }, 'p module m needs id, appliesTo, providers, and rules'],
    ['forges', { id: 'f', matches: fn }, 'p forge f needs id, matches, and open'],
    ['ci', { id: 'c' }, 'p CI provider c needs id and detect'],
    ['agents', { id: 'a', create: fn }, 'p agent a needs id, command, and create'],
    ['reviewers', { id: 'r' }, 'p reviewer r needs id and read'],
    ['bots', { owns: fn }, 'p update bot 0 needs id and owns'],
    ['ecosystems', { id: '' }, 'p ecosystem 0 needs id'],
    [
      'reports',
      { id: 'x', artifact: 'a' },
      'p report format x needs id, artifact, sniff, and parse',
    ],
    ['asks', { id: 'q', topic: 'p:release' }, 'p asker q needs id, topic, and ask'],
  ])('checks the shape of %s', (category, entry, issue) => {
    expect(pluginIssues({ name: 'p', [category]: [entry] })).toEqual([issue]);
  });

  it('rejects a category that is not an array and repeated ids within one', () => {
    expect(pluginIssues({ name: 'p', agents: {} })).toEqual(['p agents is not an array']);
    const bot = { id: 'b', owns: fn };
    expect(pluginIssues({ name: 'p', bots: [bot, bot, bot] })).toEqual([
      'p has two bots with the id b',
    ]);
  });
});
