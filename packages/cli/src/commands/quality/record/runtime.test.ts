import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { RunEvent } from '@tolva/core';
import { builtinModules } from '../../../runtime/builtins/index.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { repositoryWithRemote } from '../../../runtime/git/git.fixtures.ts';
import { recordCommand } from './index.ts';

const config = 'verify:\n  runtime:\n    smoke:\n      - name: start\n        run: test -f app\n';
const files = {
  'greeting.txt': 'hello\n',
  '.tolva/config.yml': config,
  '.tolva/features/greet.md':
    '---\nid: greet\nstatus: invariant\n---\n\n# Greet\n\n## Claims\n\n- Prints hello.\n',
  '.tolva/features/greet.cases.yml':
    '- claim: Prints hello.\n  run: cat greeting.txt\n  stdout: hello\n',
};

async function recorded(...args: string[]) {
  const { root, git } = await repositoryWithRemote(files);
  const events: RunEvent[] = [];
  const sink = (event: RunEvent) => events.push(event);
  const io = fakeIo(
    { [join(root, '.tolva/config.yml')]: config },
    { cwd: root, env: { PATH: process.env.PATH }, events: sink },
  );
  const command = recordCommand(builtinModules, async () => fakeForge());
  const code = await run(['quality:record', '--local', ...args], [command] as never, io);
  const results = events.filter((e) => e.kind === 'claim/result' || e.kind === 'smoke/result');
  return { code, head: git('rev-parse', 'HEAD'), results };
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
    expect((await recorded()).results).toEqual([]);
  });
});
