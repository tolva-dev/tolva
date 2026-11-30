import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { RunEvent } from '@tolva/core';
import { builtinModules } from '../../../runtime/builtins/index.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { memoryReader } from '../../../runtime/history/events.ts';
import { run } from '../../../runtime/cli/run.ts';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { repositoryWithRemote } from '../../../runtime/git/git.fixtures.ts';
import { recordCommand } from './index.ts';
import { hasRuntimeResults } from './runtime.ts';

const config = 'verify:\n  runtime:\n    smoke:\n      - name: start\n        run: test -f app\n';
const files = {
  'greeting.txt': 'hello\n',
  '.tolva/config.yml': config,
  '.tolva/features/greet.md':
    '---\nid: greet\nstatus: invariant\n---\n\n# Greet\n\n## Claims\n\n- Prints hello.\n',
  '.tolva/features/greet.cases.yml':
    '- claim: Prints hello.\n  run: cat greeting.txt\n  stdout: hello\n',
};

/** A repository with a run log, recorded by `quality:record --local` as often as asked. */
async function repository() {
  const { root, git } = await repositoryWithRemote(files);
  const log: RunEvent[] = [];
  const record = async (...args: string[]) => {
    const before = log.length;
    const io = fakeIo(
      { [join(root, '.tolva/config.yml')]: config },
      {
        ...{ cwd: root, env: { PATH: process.env.PATH } },
        ...{ events: (event: RunEvent) => log.unshift(event), history: memoryReader(log) },
      },
    );
    const command = recordCommand(builtinModules, async () => fakeForge());
    const code = await run(
      ['quality:record', '--local', '--json', ...args],
      [command] as never,
      io,
    );
    const results = log
      .slice(0, log.length - before)
      .filter(isRuntimeResult)
      .reverse();
    return { code, result: JSON.parse(io.out.join('')).result, results };
  };
  return { record, head: git('rev-parse', 'HEAD') };
}

const isRuntimeResult = (event: RunEvent) =>
  event.kind === 'claim/result' || event.kind === 'smoke/result';

async function recorded(...args: string[]) {
  const { record, head } = await repository();
  return { ...(await record(...args)), head };
}

describe('quality:record --runtime', () => {
  it('records the claim and smoke results of the recorded commit for the repository', async () => {
    const { code, head, results } = await recorded('--runtime');
    expect(code).toBe(0);
    expect(results.map(({ subject, version, payload }) => ({ subject, version, payload }))).toEqual(
      [
        {
          subject: { kind: 'repository' },
          version: head,
          payload: { feature: 'greet', claim: 'Prints hello.', side: 'head', result: 'pass' },
        },
        {
          subject: { kind: 'repository' },
          version: head,
          payload: {
            name: 'start',
            side: 'head',
            result: 'fail',
            reason: 'exited with 1, expected 0',
          },
        },
      ],
    );
  });

  it('runs nothing without the opt-in', async () => {
    const { results, result } = await recorded();
    expect(results).toEqual([]);
    expect(result.runtime).toBeUndefined();
  });

  it('says it recorded the runtime results of the commit it measured', async () => {
    const { result, head } = await recorded('--runtime');
    expect(result).toMatchObject({ commit: head, recorded: true, runtime: 'recorded' });
  });

  it('records the runtime results of a commit whose values were recorded without them', async () => {
    const { record } = await repository();
    await record();
    const { result, results } = await record('--runtime');
    expect(result).toMatchObject({ recorded: false, runtime: 'recorded' });
    expect(results).toHaveLength(2);
  });

  it('skips a commit already recorded with its runtime results', async () => {
    const { record } = await repository();
    await record('--runtime');
    const { result, results } = await record('--runtime');
    expect(result).toMatchObject({ recorded: false, runtime: 'already-recorded' });
    expect(results).toEqual([]);
  });
});

describe('hasRuntimeResults', () => {
  const at = (kind: string, version: string, payload: object = {}) =>
    ({ repo: 'o/r', subject: { kind: 'repository' }, version, kind, payload }) as RunEvent;
  const marker = (version: string, runtime: string) =>
    at('command/run', version, { command: 'quality:record', envelope: { result: { runtime } } });

  it.each<[string, RunEvent[], boolean]>([
    ['nothing recorded', [], false],
    ['claim results of the commit', [at('claim/result', 'c1')], true],
    ['smoke results of the commit', [at('smoke/result', 'c1')], true],
    ['results of another commit', [at('claim/result', 'c0')], false],
    ['a record run that recorded them, with no checks', [marker('c1', 'recorded')], true],
    ['a record run that skipped them', [marker('c1', 'already-recorded')], false],
  ])('%s', (_name, events, expected) => {
    expect(hasRuntimeResults(memoryReader(events), 'o/r', 'c1')).toBe(expected);
  });
});
