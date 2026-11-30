import { buildTask, runEdit, type AgentReply } from '@tolva/agents';
import { defaultIntentRules } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import {
  editingAgent,
  editReply,
  expectRendered,
  hostile,
  hostileShort,
  postedTexts,
} from '../../../runtime/edits/edits.fixtures.ts';
import { commentWrites } from '../../../runtime/edits/intents.ts';
import { repositoryWithRemote } from '../../../runtime/git/git.fixtures.ts';
import { agentNotes } from './intents.ts';

const fields: Partial<AgentReply> = {
  summary: hostileShort,
  result: { resolved: [], remaining: [] },
  changes: [{ path: 'a.ts', why: hostile }],
  intents: [
    { kind: 'comment', body: hostile },
    { kind: 'suppress', fingerprint: 'f', reason: hostile },
    { kind: 'followup', title: hostile, body: hostile },
  ],
};

async function edited(cwd: string) {
  const agent = editingAgent([
    { files: { 'a.ts': 'fixed' }, reply: editReply('fix-signals', 'done', fields) },
  ]);
  const task = buildTask('fix-signals', {
    goal: 'g',
    instructions: 'i',
    context: { repository: 'o/r', head: 'h' },
  });
  return runEdit(agent, task, { cwd, check: async () => ({ ok: true as const, value: true }) });
}

describe('model text in an improve pull request', () => {
  it('renders the notes in the body and the comment intents', async () => {
    const { root } = await repositoryWithRemote({ 'a.ts': 'broken' });
    const edit = await edited(root);
    const notes = await agentNotes(root, edit, defaultIntentRules);
    expectRendered(notes);
    expect(notes).toContain('follow-up: Look at `@octocat`');
    const call = { source: { command: 'stage:improve' }, rules: defaultIntentRules };
    const posted = commentWrites({ number: 7, head: '' }, edit, call, {}).flatMap(postedTexts);
    expect(posted).toHaveLength(1);
    posted.forEach(expectRendered);
  });
});
