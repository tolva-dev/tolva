import type { Module, Rule } from '@tolva/core';
import { staticArtifacts } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { agentRulesOf, onlyArtifacts } from './agent-rules.ts';

const rule = (id: string, fields: Partial<Rule> = {}): Rule => ({
  id,
  summary: id,
  aspect: 'maintainability',
  severity: 'low',
  uses: [],
  detect: () => [],
  ...fields,
});

const moduleOf = (id: string, rules: Rule[], artifacts?: string[]): Module => ({
  id,
  summary: id,
  appliesTo: () => true,
  providers: [],
  rules,
  ...(artifacts && { requires: { artifacts } }),
});

const remeasured = { remeasure: 'tolva-coverage', batch: 1 };
const modules = [
  moduleOf('plain', [rule('plain/briefed', { brief: 'b' }), rule('plain/report')]),
  moduleOf('tests', [rule('tests/slow', { brief: 'faster' })], ['tolva-tests']),
  moduleOf(
    'coverage',
    [rule('coverage/lines', { brief: 't', agentFix: remeasured })],
    ['tolva-coverage'],
  ),
];

describe('agentRulesOf', () => {
  it('keeps briefed rules, and artifact rules only when they can re-measure the artifact', () => {
    const rules = agentRulesOf(modules);
    expect([...rules.briefs.keys()]).toEqual(['plain/briefed', 'coverage/lines']);
    expect([...rules.policies]).toEqual([['coverage/lines', remeasured]]);
    expect([...rules.artifacts]).toEqual(['tolva-coverage']);
  });

  it('reads no artifact without modules', () => {
    expect(agentRulesOf([]).artifacts.size).toBe(0);
  });
});

describe('onlyArtifacts', () => {
  it('reads the named artifacts and hides the others', async () => {
    const source = staticArtifacts({ 'tolva-coverage': { a: '1' }, 'tolva-tests': { b: '2' } });
    const only = onlyArtifacts(source, new Set(['tolva-coverage']));
    expect(await only.get('tolva-coverage')).toEqual(new Map([['a', '1']]));
    expect(await only.get('tolva-tests')).toBeUndefined();
  });
});
