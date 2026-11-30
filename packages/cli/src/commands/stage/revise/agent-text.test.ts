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
import { blockedDetail, declinedDetail } from '../../../runtime/edits/notes.ts';
import { pullDetails } from '../../../runtime/forge/forge.fixtures.ts';
import type { PushOutcome } from './push.ts';
import { pushWrites } from './push-writes.ts';

const fields: Partial<AgentReply> = {
  summary: hostileShort,
  result: { cause: hostile },
  changes: [{ path: 'a.ts', why: hostile }],
  blockers: [{ kind: 'decision', detail: hostile }],
  intents: [
    { kind: 'comment', body: hostile },
    { kind: 'decision', question: hostile, options: [hostile] },
    { kind: 'followup', title: hostile, body: hostile },
  ],
};

async function edited(status: AgentReply['status']) {
  const agent = editingAgent([{ reply: editReply('repair-tests', status, fields) }]);
  const task = buildTask('repair-tests', {
    goal: 'g',
    instructions: 'i',
    context: { repository: 'o/r', head: 'h' },
  });
  const check = async () => ({ ok: true as const, value: true });
  return runEdit(agent, task, { cwd: '/w', check });
}

async function prepared(status: AgentReply['status']): Promise<PushOutcome> {
  const edit = await edited(status);
  const record = { edit, files: ['a.ts'] };
  if (edit.status === 'blocked')
    return { outcome: 'blocked', detail: blockedDetail(edit.report), edit: record };
  if (edit.status === 'declined')
    return { outcome: 'declined', detail: declinedDetail(edit.report), edit: record };
  return { outcome: 'ready', detail: 'repaired the tests', sha: 'abc', edit: record };
}

describe('model text in revise comments', () => {
  it.each<AgentReply['status']>(['done', 'blocked', 'declined'])(
    'renders the notes, details, and comment intents of a %s edit',
    async (status) => {
      const writes = pushWrites(pullDetails(), 'fix', await prepared(status), defaultIntentRules);
      const posted = writes.flatMap(postedTexts);
      expect(posted.length).toBeGreaterThanOrEqual(2);
      posted.forEach(expectRendered);
      expect(writes.filter((write) => write.source.intent === 'comment')).toHaveLength(1);
    },
  );
});
