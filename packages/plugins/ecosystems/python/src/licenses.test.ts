import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { RepoFacts } from '@tolva/plugin';
import { licenseListing, pipInspect } from './licenses.ts';

/** Recorded from `uvx pip --python .venv/bin/python inspect` (pip 26.3) after `uv sync`, trimmed. */
const recorded = readFileSync(new URL('./pip-inspect.fixture.json', import.meta.url), 'utf8');

const facts = (packageManagers: string[]): RepoFacts => ({
  languages: ['python'],
  packageManagers,
  testRunners: [],
  ci: [],
});

describe('pip inspect format', () => {
  it('reads one component per installed distribution, leaving out the project', () => {
    const components = pipInspect.parse(recorded);
    expect(components.map((each) => each.name)).not.toContain('demo');
    expect(components).toHaveLength(7);
    expect(components).toContainEqual({
      name: 'typing_extensions',
      version: '4.16.0',
      purl: 'pkg:pypi/typing-extensions@4.16.0',
      licenses: ['PSF-2.0'],
    });
    expect(components.find((each) => each.name === 'certifi')?.licenses).toEqual(['MPL-2.0']);
  });

  it.each([
    ['the recorded report', recorded, true],
    ['cargo metadata', '{"packages":[],"workspace_members":[]}', false],
    ['a pnpm listing', '{"MIT":[{"name":"a","versions":["1.0.0"]}]}', false],
    ['text', 'not json', false],
  ])('recognizes %s: %s', (_case, text, expected) => {
    expect(pipInspect.sniff('licenses.json', text)).toBe(expected);
  });
});

describe('licenseListing', () => {
  it.each([
    ['uv', 'uvx pip --python .venv/bin/python inspect > reports/licenses.json'],
    ['pip', 'python -m pip inspect > reports/licenses.json'],
    ['poetry', 'python -m pip inspect > reports/licenses.json'],
  ])('inspects the environment %s installs into', (manager, command) => {
    const listing = licenseListing(facts([manager]));
    expect(listing.path).toBe('reports/licenses.json');
    expect(listing.steps.join('\n')).toContain(command);
  });
});
