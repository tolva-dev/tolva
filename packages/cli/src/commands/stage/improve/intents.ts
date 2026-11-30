import type { IntentRules } from '@tolva/core';
import { commentWrites } from '../../../runtime/edits/intents.ts';
import { editNotes } from '../../../runtime/edits/notes.ts';
import type { AnyEdit } from '../../../runtime/edits/outcome.ts';
import type { Writer } from '../../../runtime/writer/writer.ts';
import { changedFiles } from './fix-checks.ts';

/** The agent's notes for the pull request body; the writer renders the body as `pull-open`. */
export async function agentNotes(path: string, edit: AnyEdit, rules: IntentRules): Promise<string> {
  return editNotes(edit, await changedFiles(path), rules);
}

/** The agent's `comment` intents, on the pull request it just opened, through the writer. */
export async function postCommentIntents(
  writer: Writer,
  number: number,
  edit: AnyEdit,
  rules: IntentRules,
): Promise<void> {
  const call = { source: { command: 'stage:improve' }, rules };
  const writes = commentWrites({ number, head: '' }, edit, call, {});
  if (writes.length > 0) await writer.write(writes);
}
