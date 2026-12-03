import { describe, expect, it } from 'vitest';
import { eventRecorder } from '../../../../runtime/history/events.ts';
import { bugfix, single } from '../../../../runtime/recipes/evidence/evidence.fixtures.ts';
import { recipeEvidenceOf } from '../recipe-evidence.ts';
import { verifyReport } from './index.ts';
import { recipeSection } from './recipe.ts';
import { sampleInput } from './report.fixtures.ts';

const commit = 'a1b2c3d'.padEnd(40, '0');

function logWith(payload = bugfix) {
  const events = eventRecorder(undefined);
  const subject = { kind: 'pull' as const, number: 5 };
  events.record({ repo: 'o/r', subject, version: commit, kind: 'recipe/result', payload });
  return events.query;
}

describe('recipeEvidenceOf', () => {
  it.each([
    ['build', true],
    ['improve', true],
    ['human', false],
    ['dependency', false],
  ])('reads the evidence of a pull request from %s: %s', (origin, found) => {
    const evidence = recipeEvidenceOf(logWith(), { repo: 'o/r', number: 5, origin });
    expect(evidence !== undefined).toBe(found);
  });

  it('finds nothing for another pull request', () => {
    expect(recipeEvidenceOf(logWith(), { repo: 'o/r', number: 6, origin: 'build' })).toBe(
      undefined,
    );
  });
});

describe('recipeSection', () => {
  it('shows the steps linked into the commit tolva opened, and the run log commands', () => {
    const input = { ...sampleInput(), head: commit, number: 5, recipe: { result: bugfix, commit } };
    const section = recipeSection(input);
    expect(section).toMatchObject({ status: 'pass', result: '`bugfix` · 3 of 3 steps passed' });
    const body = section?.body.join('\n') ?? '';
    expect(body).toContain('at [`a1b2c3d`](');
    expect(body).not.toContain('Stale');
    expect(body).toContain(`/blob/${commit}/src/a.test.ts`);
    expect(body).toContain('`tolva operate:log --pr 5 --kind recipe/result`');
    expect(verifyReport(input)).toContain('<b>Recipe evidence</b>');
  });

  it('says the evidence is stale once the head moved past the commit tolva opened', () => {
    const input = { ...sampleInput(), number: 5, recipe: { result: bugfix, commit } };
    const section = recipeSection(input);
    expect(section).toMatchObject({
      status: 'info',
      result: '`bugfix` · 3 of 3 steps passed · stale',
    });
    const body = section?.body.join('\n') ?? '';
    expect(body).toContain('**Stale**: the head is now [`c3f8bb0`](');
    expect(body).toContain(`/blob/${commit}/src/a.test.ts`);
  });

  it('says why the gates were not run again on the later head', () => {
    const recipe = { result: bugfix, commit, notRerun: 'no `revise.test` is configured' };
    const body = recipeSection({ ...sampleInput(), recipe })?.body.join('\n') ?? '';
    expect(body).toContain('The gates were not run again: no `revise.test` is configured.');
  });

  it('says the gates ran again on the head when Verify re-ran them', () => {
    const result = { ...bugfix, stage: 'verify' };
    const input = { ...sampleInput(), head: commit, recipe: { result, commit } };
    const section = recipeSection(input);
    expect(section).toMatchObject({ status: 'pass' });
    expect(section?.body[0]).toContain('Gates run again by `stage:verify`');
  });

  it('is left out without evidence beyond the edit', () => {
    expect(recipeSection(sampleInput())).toBeUndefined();
    const input = { ...sampleInput(), recipe: { result: single, commit } };
    expect(recipeSection(input)).toBeUndefined();
  });
});
