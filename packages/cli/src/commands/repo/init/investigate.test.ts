import type { Agent } from '@tolva/agents';
import type { RunEvent } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { repositoryWithRemote } from '../../../runtime/git/git.fixtures.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { builtinModules } from '../../../runtime/builtins/index.ts';
import { initBody } from './body.ts';
import { initCommand } from './index.ts';
import { investigateSetup } from './investigate.ts';
import { runtimeLines, withInvestigation } from './runtime-hints.ts';

const found = {
  setup: 'make deps',
  smoke: [
    { name: 'cli help', run: './bin/app --help', stdout: 'Usage' },
    { name: 'fetch', run: 'curl -fsS localhost:3000', stdout: null },
  ],
};
const scope = { repository: 'acme/app', head: 'abc', budget: {} };

function reply(result: unknown, status = 'done', summary = 'Investigated.'): string {
  const blockers = status === 'done' ? [] : [{ kind: 'information', detail: 'no app' }];
  return JSON.stringify({ status, summary, result, changes: [], blockers, intents: [] });
}

function agentReplying(message: string, ok = true): Agent {
  return {
    name: 'claude',
    run: async () => ({ agent: 'claude', ok, message, ...(!ok && { error: 'timed out' }) }),
  };
}

describe('investigateSetup', () => {
  it('keeps plain local commands and lists the dropped ones', async () => {
    const result = await investigateSetup(agentReplying(reply(found)), '/w', { smoke: [] }, scope);
    expect(result.found).toEqual({
      setup: 'make deps',
      smoke: [{ name: 'cli help', run: './bin/app --help', expect: { stdout: 'Usage' } }],
      rejected: ['smoke "curl -fsS localhost:3000": runs a network client'],
    });
  });

  it.each([
    [agentReplying('', false), { error: 'timed out' }],
    [
      agentReplying(reply(found, 'declined', 'No app.')),
      { stopped: 'declined: No app. Blockers: information: no app' },
    ],
  ])('uses nothing from a failed or stopped call', async (agent, why) => {
    const result = await investigateSetup(agent, '/w', { smoke: [] }, scope);
    expect(result).toMatchObject({ found: { smoke: [], rejected: [] }, ...why });
  });
});

describe('withInvestigation', () => {
  const help = { name: 'cli help', run: './bin/app --help' };

  it('fills the setup files lack and adds new smoke checks, marking them', () => {
    const merged = withInvestigation(
      { smoke: [help] },
      { setup: 'make', smoke: [help], rejected: [] },
    );
    expect(merged).toEqual({ setup: 'make', smoke: [help], investigated: ['setup'] });
    const lines = runtimeLines(merged);
    expect(lines).toContain(
      '# Found by an agent reading the code rather than declared in files: setup.',
    );
    expect(lines).toContain('#     setup: make');
  });

  it("keeps the files' setup over the investigated one", () => {
    const check = { name: 'version', run: './bin/app -v' };
    const merged = withInvestigation(
      { setup: 'npm ci', smoke: [] },
      { setup: 'make', smoke: [check], rejected: [] },
    );
    expect(merged).toEqual({ setup: 'npm ci', smoke: [check], investigated: ['version'] });
    expect(runtimeLines(merged).join('\n')).toContain(
      'rather than declared in files: smoke "version".',
    );
  });
});

describe('repo:init --investigate', () => {
  it('reports what it added and dropped and records the call', async () => {
    const { root } = await repositoryWithRemote({ 'a.txt': '' });
    const reviewer = agentReplying(reply(found));
    const command = initCommand(
      builtinModules,
      async () => fakeForge(),
      () => ({ reviewer, refuter: reviewer }),
    );
    const events: RunEvent[] = [];
    const io = fakeIo({}, { cwd: root, events: (event) => events.push(event) });
    await run(['init', '--investigate', '--dry-run'], [command] as never, io);
    expect(io.out[0]).toContain(
      'Investigated by claude: setup, cli help, commented out in .tolva/config.yml.',
    );
    expect(io.out[0]).toContain(
      '  dropped smoke "curl -fsS localhost:3000": runs a network client',
    );
    expect(events.map((event) => event.kind)).toEqual(['agent/task', 'agent/report']);
    expect(events[0]?.payload).toMatchObject({
      stage: 'init',
      task: { kind: 'investigate-setup' },
    });
  });

  it('lists the investigated commands in the pull request body', () => {
    const report = { aspects: [] } as never;
    const identity = { kind: 'user', actor: 'me' } as never;
    const investigation = { agent: 'claude', added: ['setup'], rejected: ['smoke "x": why'] };
    const body = initBody([], report, identity, undefined, investigation);
    expect(body).toContain('## Investigated setup');
    expect(body).toContain('- `setup`\n- Dropped smoke "x": why');
  });

  it('keeps each dropped command on its bullet line', () => {
    const report = { aspects: [] } as never;
    const identity = { kind: 'user', actor: 'me' } as never;
    const rejected = ['setup "make\n## Owned\n- x": not a single line'];
    const investigation = { agent: 'claude', added: [], rejected };
    const body = initBody([], report, identity, undefined, investigation);
    expect(body).toContain('- Dropped setup "make ## Owned - x": not a single line\n');
    expect(body).not.toContain('\n## Owned');
  });
});
