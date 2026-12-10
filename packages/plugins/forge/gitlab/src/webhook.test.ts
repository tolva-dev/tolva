import { describe, expect, it } from 'vitest';
import { gitlabWebhook } from './webhook.ts';
import {
  issueNoteHook,
  mergeRequestHook,
  noteHook,
  pipelineHook,
  pushHook,
} from './webhook.fixtures.ts';

const webhook = gitlabWebhook(['gitlab.com']);
const repo = { owner: 'group/sub', name: 'proj', baseUrl: 'https://gitlab.com' };

function delivery(body: unknown, headers: Record<string, string> = {}) {
  return { headers: { 'x-gitlab-event': 'Hook', ...headers }, body: JSON.stringify(body) };
}

describe('gitlabWebhook', () => {
  it('accepts only GitLab deliveries and checks their secret token', () => {
    expect(webhook.accepts(delivery({}))).toBe(true);
    expect(webhook.accepts({ headers: { 'x-github-event': 'push' }, body: '' })).toBe(false);
    expect(webhook.verify(delivery({}, { 'x-gitlab-token': 's3cret' }), 's3cret')).toBe(true);
    expect(webhook.verify(delivery({}, { 'x-gitlab-token': 'guess' }), 's3cret')).toBe(false);
    expect(webhook.verify(delivery({}), 's3cret')).toBe(false);
  });

  it.each([
    [
      'a merge request with new commits',
      mergeRequestHook,
      { kind: 'pull-updated', number: 7, head: true },
    ],
    [
      'a merge request labeled',
      { ...mergeRequestHook, object_attributes: { iid: 7, action: 'update' } },
      { kind: 'pull-updated', number: 7, head: false },
    ],
    [
      'a note on a merge request',
      noteHook,
      { kind: 'comment', number: 7, body: '/tolva accept 9f2c', at: '2026-12-01T10:05:00.000Z' },
    ],
    [
      'a note on an issue',
      issueNoteHook,
      { kind: 'comment', number: 3, body: 'Sounds good', at: '2026-12-01T10:05:00.000Z' },
    ],
    ['a finished merge request pipeline', pipelineHook, { kind: 'checks-completed', number: 7 }],
    ['a push to the default branch', pushHook, { kind: 'base-moved', sha: 'c'.repeat(40) }],
  ])('reads %s', (_, hook, trigger) => {
    expect(webhook.read(delivery(hook))).toEqual({ repo, triggers: [trigger] });
  });

  it.each([
    ['a running pipeline', { ...pipelineHook, object_attributes: { status: 'running' } }],
    ['a branch pipeline', { ...pipelineHook, merge_request: null }],
    ['a push to another branch', { ...pushHook, ref: 'refs/heads/topic' }],
    ['a deleted default branch', { ...pushHook, after: '0'.repeat(40) }],
    ['a job hook', { object_kind: 'build', project: pushHook.project }],
    ['a project on an unknown host', { ...pushHook, project: { web_url: 'https://x.test/a/b' } }],
  ])('ignores %s', (_, hook) => {
    expect(webhook.read(delivery(hook))).toBeUndefined();
  });

  it('ignores a body that is not JSON', () => {
    expect(webhook.read({ headers: {}, body: 'not json' })).toBeUndefined();
  });

  it.each([
    [{ GITLAB_WEBHOOK_SECRET: 'env' }, { webhookSecret: 'cfg' }, 'env'],
    [{}, { webhookSecret: 'cfg' }, 'cfg'],
    [{}, { webhookSecretPath: '~/hook' }, 'from-file'],
    [{}, undefined, undefined],
  ])('reads the secret in order', async (env, settings, secret) => {
    const readFile = async (path: string) => (path === '/h/hook' ? 'from-file\n' : '');
    const sources = { env, home: '/h', settings, readFile, run: async () => '' };
    expect(await webhook.secret(sources)).toBe(secret);
  });
});
