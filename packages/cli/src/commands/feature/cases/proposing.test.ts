import type { Agent } from '@tolva/agents';
import { parseFeature } from '@tolva/core';
import type { Forge } from '@tolva/forge';
import { describe, expect, it, vi } from 'vitest';
import { run } from '../../../runtime/cli/run.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { fakeForge, pullDetails } from '../../../runtime/forge/forge.fixtures.ts';
import { repositoryWithRemote } from '../../../runtime/git/git.fixtures.ts';
import { featureCasesCommand } from './index.ts';
import { proposesClaims, withProposals } from './proposing.ts';

const covered = [
  '---\nid: order-list\nstatus: invariant\n---\n# Order list\n\n## Claims\n\n- Lists orders.\n',
].join('');
const base = {
  '.tolva/config.yml': 'features:\n  propose: true\n',
  '.tolva/features/order-list.md': covered,
  '.tolva/features/order-list.cases.yml': '- { claim: Lists orders., run: node a.js list }\n',
};
const proposal = (feature: string, claim: string, title: string | null = null) => ({
  ...{ feature, claim, title, run: 'node a.js export', exit: null, stdout: 'id,', stderr: null },
});
const proposed = [
  proposal('order-export', 'Exports orders as CSV.', 'Order export'),
  proposal('order-list', 'Lists orders by date.'),
];

function agentProposing(): Agent & { run: ReturnType<typeof vi.fn> } {
  const result = { cases: [], proposed };
  const report = { status: 'done', summary: 'S', result, changes: [], blockers: [], intents: [] };
  const message = JSON.stringify(report);
  return { name: 'claude', run: vi.fn(async () => ({ agent: 'claude', ok: true, message })) };
}

async function cases(root: string, forge: Forge, agent: Agent, ...args: string[]) {
  const io = fakeIo({}, { cwd: root });
  const command = featureCasesCommand(
    async () => forge,
    () => ({ reviewer: agent, refuter: agent }),
  );
  const code = await run(['feature:cases', '--pr', '5', ...args], [command] as never, io);
  return { code, out: io.out.join('\n') };
}

async function pulled(files: Record<string, string>, headRef = 'feature') {
  const repo = await repositoryWithRemote(files);
  repo.git('push', '-q', 'origin', 'HEAD:refs/pull/5/head');
  const head = repo.git('rev-parse', 'HEAD');
  const target = { url: repo.remote, username: 'x-access-token', password: 'token' };
  const forge = fakeForge({
    pullRequest: vi.fn(async () => pullDetails({ number: 5, headSha: head, headRef })),
    changedFiles: vi.fn(async () => ['src/export.js']),
    pushTarget: vi.fn(async () => target),
  });
  return { ...repo, forge };
}

describe('feature:cases proposing claims for unclaimed behavior', () => {
  it('proposes goal claims with their cases, never to an invariant feature', async () => {
    const { root, git, forge } = await pulled(base);
    const agent = agentProposing();
    const { code, out } = await cases(root, forge, agent);
    expect(code).toBe(0);
    expect(out).toContain('order-export: new goal feature in .tolva/features/order-export.md');
    expect(out).toContain('  proposed: Exports orders as CSV.');
    expect(out).toContain(
      'dropped proposed claim order-list: "Lists orders by date.": the feature is invariant',
    );
    const prompt = String(agent.run.mock.calls[0]?.[0]?.prompt);
    expect(prompt).toContain('order-list (invariant): Order list');
    git('fetch', '-q', 'origin');
    const text = git('show', 'origin/tolva/claim-cases-pr-5:.tolva/features/order-export.md');
    expect(parseFeature('.tolva/features/order-export.md', text)).toMatchObject({
      ...{ id: 'order-export', status: 'goal', title: 'Order export' },
      claims: ['Exports orders as CSV.'],
    });
    const cases_ = git(
      'show',
      'origin/tolva/claim-cases-pr-5:.tolva/features/order-export.cases.yml',
    );
    expect(cases_).toContain('run: node a.js export');
    const [input] = vi.mocked(forge.createPullRequest).mock.calls[0] ?? [];
    expect(input?.title).toBe('feat(features): propose goal claims with cases');
    expect(input?.body).toContain('**Proposed claims.**');
    expect(input?.body).toContain('<!-- tolva:claim-cases order-export -->');
  });

  it.each([
    ['without the opt-in', { ...base, '.tolva/config.yml': '' }, 'feature'],
    ["for tolva's own branches", base, 'tolva/improve/unused-file'],
  ])('calls no agent %s when every claim has a case', async (_, files, headRef) => {
    const { root, forge } = await pulled(files, headRef);
    const agent = agentProposing();
    const { out } = await cases(root, forge, agent, '--dry-run');
    expect(out).toContain('#5 touches no goal or invariant feature');
    expect(agent.run).not.toHaveBeenCalled();
  });
});

describe('proposesClaims', () => {
  it.each([
    [true, { headRef: 'feature' }, true],
    [undefined, { headRef: 'feature' }, false],
    [true, undefined, false],
    [true, { headRef: 'tolva/build/x' }, false],
  ])('with propose %j and %j: %j', (propose, details, expected) => {
    expect(proposesClaims(propose, details)).toBe(expected);
  });
});

describe('withProposals', () => {
  it('adds claims to an existing goal feature and its cases after the drafted ones', async () => {
    const text = '---\nid: greet\nstatus: goal\n---\n# Greet\n\n## Claims\n\n- Greets.\n';
    const known = [{ ...parseFeature('.tolva/features/greet.md', text), text }];
    const drafted = [
      { path: '.tolva/features/greet.cases.yml', content: '- claim: Greets.\n  run: a\n' },
    ];
    const claims = ['Waves.'];
    const proposal = { feature: 'greet', created: false, title: 'Greet', claims };
    const cases = [{ claim: 'Waves.', run: 'b' }];
    const files = await withProposals(drafted, [{ ...proposal, cases }], {
      ...{ known, covered: () => false },
      read: async () => undefined,
    });
    expect(files).toEqual([
      { path: '.tolva/features/greet.md', content: expect.stringContaining('- Greets.\n- Waves.') },
      {
        path: '.tolva/features/greet.cases.yml',
        content: '- claim: Greets.\n  run: a\n- claim: Waves.\n  run: b\n',
      },
    ]);
  });
});
