import { describe, expect, it } from 'vitest';
import { memoryFs } from '@tolva/core/testing';
import { anchoredRoutes, routeText, stepIdentity } from './zizmor-route.ts';

const workflow = {
  jobs: {
    test: {
      steps: [
        { uses: 'actions/checkout@v4' },
        { name: 'Install', run: 'npm ci' },
        { run: 'npm test' },
        { uses: 'actions/checkout@v5' },
        { with: { a: 1 } },
      ],
    },
  },
};

describe('stepIdentity', () => {
  it.each([
    [{ id: 'test', name: 'Check', run: 'npm test' }, 'id:test'],
    [{ name: 'Install', run: 'npm ci' }, 'name:Install'],
    [{ uses: 'actions/checkout@0123abc' }, 'uses:actions/checkout'],
    [{ run: 'npm test' }, 'run:328e123c6385'],
    [{ with: {} }, undefined],
    [null, undefined],
  ])('%j is %s', (step, identity) => {
    expect(stepIdentity(step)).toBe(identity);
  });
});

describe('routeText', () => {
  it.each([
    [['jobs', 'test', 'steps', 0, 'uses'], 'jobs.test.steps[uses:actions/checkout#1].uses'],
    [['jobs', 'test', 'steps', 1], 'jobs.test.steps[name:Install#1]'],
    [['jobs', 'test', 'steps', 3], 'jobs.test.steps[uses:actions/checkout#2]'],
    [['jobs', 'test', 'steps', 4], 'jobs.test.steps[4]'],
    [['jobs', 'test'], 'jobs.test'],
  ])('%j reads %s', (segments, text) => {
    expect(routeText(segments, workflow)).toBe(text);
  });

  it('keeps indexes without the document', () => {
    expect(routeText(['jobs', 'test', 'steps', 0, 'uses'])).toBe('jobs.test.steps[0].uses');
  });
});

describe('anchoredRoutes', () => {
  it('reads each file once and falls back to indexes where it cannot parse', async () => {
    const fs = memoryFs({ 'a.yml': 'steps:\n  - run: x\n', 'b.yml': ': [' });
    const findings = [
      { path: 'a.yml', segments: ['steps', 0] },
      { path: 'b.yml', segments: ['steps', 0] },
    ];
    expect((await anchoredRoutes(findings, fs)).map((f) => f.anchor)).toEqual([
      'steps[run:2d711642b726#1]',
      'steps[0]',
    ]);
  });
});
