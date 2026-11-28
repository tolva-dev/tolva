import { describe, expect, it } from 'vitest';
import { signalsOf } from '../check.fixtures.ts';
import { ci } from './index.ts';

const facts = { ci: ['github-actions'] };

describe('ci/circleci-legacy-config', () => {
  it.each(['version: 2', 'version: 2.0', "version: '2' # old"])('reports %s', async (line) => {
    const [found] = await signalsOf(
      ci,
      { '.circleci/config.yml': `${line}\njobs: {}\n` },
      { ci: ['circleci'] },
    );
    expect(found).toMatchObject({ rule: 'ci/circleci-legacy-config', severity: 'high' });
  });

  it('accepts version 2.1 and repositories without CircleCI', async () => {
    expect(
      await signalsOf(ci, { '.circleci/config.yml': 'version: 2.1\n' }, { ci: ['circleci'] }),
    ).toEqual([]);
    expect(await signalsOf(ci, {}, facts)).toEqual([]);
  });
});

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
  it('applies to repositories with any CI', () => {
    expect(ci.appliesTo({ languages: [], packageManagers: [], testRunners: [], ci: [] })).toBe(
      false,
    );
  });
});
