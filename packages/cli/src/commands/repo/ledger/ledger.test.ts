import { outputOf, type Module, type ProviderContext } from '@tolva/core';
import { describe, expect, it, vi } from 'vitest';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { repositoryWithRemote } from '../../../runtime/git/git.fixtures.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { recordingTools, toyModule } from '../../../runtime/tools/tools.fixtures.ts';
import { ledgerCommand } from './index.ts';

describe('repo:ledger', () => {
  it('opens one report issue per report-only rule on the default branch', async () => {
    const { root } = await repositoryWithRemote({ 'secrets.txt': 'aws\ngithub\n' });
    const forge = fakeForge();
    const { code, envelope } = await ledger(root, forge);
    expect(code).toBe(0);
    expect(envelope.result.issues).toEqual([
      { fingerprint: 'ledger/rule/secrets/leak', outcome: 'created', number: 9 },
    ]);
    expect(envelope.effects).toEqual([
      { kind: 'open-issue', target: '#9', applied: true, ref: 'ledger/rule/secrets/leak' },
    ]);
    const input = vi.mocked(forge.createIssue).mock.calls[0]?.[0];
    expect(input?.labels).toEqual(['tolva:report']);
    expect(input?.body).toContain('- `secrets.txt`: aws\n- `secrets.txt`: github');
  });

  it('plans the writes without making them on --dry-run', async () => {
    const { root } = await repositoryWithRemote({ 'secrets.txt': 'aws\n' });
    const forge = fakeForge();
    const { envelope } = await ledger(root, forge, '--dry-run');
    expect(envelope.result.issues).toEqual([
      { fingerprint: 'ledger/rule/secrets/leak', outcome: 'created' },
    ]);
    expect(envelope.effects).toEqual([
      {
        kind: 'open-issue',
        target: 'ledger/rule/secrets/leak',
        applied: false,
        ref: 'ledger/rule/secrets/leak',
      },
    ]);
    expect(forge.createIssue).not.toHaveBeenCalled();
  });

  it('closes the issue of a rule without signals', async () => {
    const { root } = await repositoryWithRemote({ 'secrets.txt': '' });
    const open = {
      number: 4,
      url: 'u',
      title: 't',
      labels: ['tolva:report'],
      state: 'open' as const,
    };
    const body = 'old\n\n<!-- tolva:fingerprint ledger/rule/secrets/leak -->\n\n<!-- tolva:own -->';
    const forge = fakeForge({
      openIssues: vi.fn(async () => [{ ...open, body }]),
      issue: vi.fn(async () => ({ ...open, body, pull: false })),
    });
    const { envelope } = await ledger(root, forge);
    expect(envelope.result.issues).toEqual([
      { fingerprint: 'ledger/rule/secrets/leak', outcome: 'closed', number: 4 },
    ]);
    expect(forge.updateIssue).toHaveBeenCalledWith(4, { state: 'closed' });
  });

  it('runs tools at the default branch', async () => {
    const { root, git } = await repositoryWithRemote({ 'a.txt': 'a' });
    const { system, calls } = recordingTools();
    const io = fakeIo({}, { cwd: root, system });
    const command = ledgerCommand([toyModule], async () => fakeForge());
    expect(await run(['repo:ledger', '--dry-run'], [command] as never, io)).toBe(0);
    const revision = git('rev-parse', 'origin/main');
    expect(calls).toEqual([{ root, revision, runs: ['toy 1.2.3'] }]);
  });
});

async function ledger(root: string, forge: ReturnType<typeof fakeForge>, ...argv: string[]) {
  const io = fakeIo({}, { cwd: root });
  const command = ledgerCommand([secrets], async () => forge);
  const code = await run(['repo:ledger', '--json', ...argv], [command] as never, io);
  return { code, envelope: JSON.parse(io.out.join('\n')) };
}

const secretsFile = {
  id: 'secrets-file',
  run: async ({ fs }: ProviderContext) => fs.read('secrets.txt'),
};

const secrets: Module = {
  id: 'secrets',
  summary: 'Finds secrets',
  appliesTo: () => true,
  providers: [secretsFile],
  rules: [
    {
      id: 'secrets/leak',
      summary: 'Leaked secrets',
      aspect: 'security',
      severity: 'high',
      uses: [secretsFile.id],
      detect: (input) =>
        (outputOf(input, secretsFile) ?? '')
          .split('\n')
          .filter(Boolean)
          .map((line) => ({
            rule: 'secrets/leak',
            module: 'secrets',
            severity: 'high' as const,
            target: { kind: 'file', id: 'secrets.txt' },
            location: { path: 'secrets.txt' },
            message: line,
            value: {},
            fingerprint: line,
            fixable: 'none' as const,
          })),
    },
  ],
};
