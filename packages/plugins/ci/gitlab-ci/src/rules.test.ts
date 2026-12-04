import { matchesGlob } from 'node:path';
import { runCheck, type FileSystem, type Signal } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { gitlabCiModule } from './index.ts';

const noFacts = { languages: [], packageManagers: [], testRunners: [] };

function memoryFs(files: Record<string, string>): FileSystem {
  return {
    read: async (path) => files[path],
    glob: async (pattern) => Object.keys(files).filter((path) => matchesGlob(path, pattern)),
  };
}

async function signalsOf(config: string, ci = ['gitlab-ci']) {
  const report = await runCheck({
    modules: [gitlabCiModule],
    fs: memoryFs({ '.gitlab-ci.yml': config }),
    facts: { ...noFacts, ci },
  });
  return report.aspects.flatMap((a) => a.indicators.flatMap((i) => i.signals)) as Signal[];
}

const sha = 'a'.repeat(40);

describe('ci/gitlab-unpinned-include', () => {
  it('reports includes that can change and accepts pinned ones', async () => {
    const config = [
      'include:',
      '  - local: .gitlab/ci/tolva.yml',
      '  - project: group/templates',
      '    file: /lint.yml',
      '  - project: group/pinned',
      `    ref: ${sha}`,
      '    file: /lint.yml',
      '  - project: group/tagged',
      '    ref: v1',
      '    file: /lint.yml',
      '  - remote: https://example.com/ci.yml',
      '  - remote: https://example.com/checked.yml',
      '    integrity: sha256-abc',
      '  - component: gitlab.com/components/sast/sast@~latest',
      '  - component: gitlab.com/components/secret/secret@2.1.0',
      '  - template: Jobs/Build.gitlab-ci.yml',
      'test:',
      '  script: [make test]',
    ].join('\n');
    const found = await signalsOf(config);
    expect(found.map((signal) => [signal.message, signal.location?.startLine])).toEqual([
      ['group/templates is included from its default branch', 3],
      ['group/tagged is included at "v1", not a commit SHA', 8],
      ['https://example.com/ci.yml is included without an integrity hash', 11],
      [
        'gitlab.com/components/sast/sast@~latest is included at "~latest", not an exact version',
        14,
      ],
    ]);
  });

  it('reads a single include and a plain string include', async () => {
    const found = await signalsOf('include: https://example.com/ci.yml\n');
    expect(found.map((signal) => signal.rule)).toEqual(['ci/gitlab-unpinned-include']);
    expect(await signalsOf('include: .gitlab/ci/a.yml\n')).toEqual([]);
  });
});

describe('ci/gitlab-only-except', () => {
  it('reports each job choosing pipelines with only or except', async () => {
    const config = [
      'stages: [test]',
      'lint:',
      '  only:',
      '    - main',
      '  script: [make lint]',
      'test:',
      '  except: [tags]',
      '  rules: []',
      'build:',
      '  rules:',
      '    - if: $CI_COMMIT_TAG',
    ].join('\n');
    const found = await signalsOf(config);
    expect(found.map((signal) => [signal.value, signal.location?.startLine])).toEqual([
      [{ job: 'lint', key: 'only' }, 3],
      [{ job: 'test', key: 'except' }, 7],
    ]);
  });

  it('leaves repositories without GitLab CI alone', async () => {
    expect(await signalsOf('lint:\n  only: [main]\n', ['github-actions'])).toEqual([]);
  });
});
