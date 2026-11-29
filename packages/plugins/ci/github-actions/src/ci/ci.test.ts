import { describe, expect, it } from 'vitest';
import { signalsOf } from '../check.fixtures.ts';
import { ci } from './index.ts';

const facts = { ci: ['github-actions'] };

describe('ci/deprecated-workflow-command', () => {
  it('reports disabled workflow commands per line', async () => {
    const workflow = [
      'jobs:',
      '  a:',
      '    steps:',
      '      - run: echo "::set-output name=x::1"',
      '      - run: echo "::add-path::/bin"',
      '      - run: echo "x=1" >> "$GITHUB_OUTPUT"',
    ].join('\n');
    const found = await signalsOf(ci, { '.github/workflows/a.yml': workflow }, facts);
    expect(found.map((s) => [s.location?.startLine, s.value.command])).toEqual([
      [4, 'set-output'],
      [5, 'add-path'],
    ]);
  });
});

describe('ci/retired-runner', () => {
  it('reports retired images but not current ones', async () => {
    const workflow =
      'jobs:\n  a:\n    runs-on: ubuntu-20.04\n  b:\n    runs-on: ubuntu-24.04\n  c:\n    runs-on: "macos-12"\n';
    const found = await signalsOf(ci, { '.github/workflows/a.yml': workflow }, facts);
    expect(found.map((s) => s.value.image)).toEqual(['ubuntu-20.04', 'macos-12']);
  });
});

describe('ci module', () => {
  it('applies to repositories with GitHub Actions', () => {
    const facts = { languages: [], packageManagers: [], testRunners: [] };
    expect(ci.appliesTo({ ...facts, ci: ['circleci'] })).toBe(false);
    expect(ci.appliesTo({ ...facts, ci: ['github-actions'] })).toBe(true);
  });
});
