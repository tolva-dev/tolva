import { matchesGlob } from 'node:path';
import { runCheck, type FileSystem, type Signal } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { circleci, circleciModule, circleciPlugin } from './index.ts';

const noFacts = { languages: [], packageManagers: [], testRunners: [], ci: [] };

function memoryFs(files: Record<string, string>): FileSystem {
  return {
    read: async (path) => files[path],
    glob: async (pattern) => Object.keys(files).filter((path) => matchesGlob(path, pattern)),
  };
}

async function signalsOf(files: Record<string, string>, ci: string[]) {
  const report = await runCheck({
    modules: [circleciModule],
    fs: memoryFs(files),
    facts: { ...noFacts, ci },
  });
  return report.aspects.flatMap((a) => a.indicators.flatMap((i) => i.signals)) as Signal[];
}

describe('ci/circleci-legacy-config', () => {
  it.each(['version: 2', 'version: 2.0', "version: '2' # old"])('reports %s', async (line) => {
    const [found] = await signalsOf({ '.circleci/config.yml': `${line}\njobs: {}\n` }, [
      'circleci',
    ]);
    expect(found).toMatchObject({ rule: 'ci/circleci-legacy-config', severity: 'high' });
  });

  it('accepts version 2.1 and repositories without CircleCI', async () => {
    expect(await signalsOf({ '.circleci/config.yml': 'version: 2.1\n' }, ['circleci'])).toEqual([]);
    expect(await signalsOf({}, ['github-actions'])).toEqual([]);
  });
});

describe('circleci provider', () => {
  it('detects the CircleCI config', async () => {
    expect(await circleci.detect(memoryFs({ '.circleci/config.yml': '' }))).toBe(true);
    expect(await circleci.detect(memoryFs({ '.github/workflows/ci.yml': '' }))).toBe(false);
  });

  it('is a plugin with the provider and its module', () => {
    expect(circleciPlugin.ci).toEqual([circleci]);
    expect(circleciPlugin.modules?.map((module) => module.id)).toEqual(['circleci']);
  });
});
