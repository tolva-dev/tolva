import { outboundText } from '@tolva/core';
import { commentWrites } from '../../../runtime/edits/intents.ts';
import { editNotes } from '../../../runtime/edits/notes.ts';
import type { AnyEdit } from '../../../runtime/edits/outcome.ts';
import type { Writer } from '../../../runtime/writer/writer.ts';
import { changedFiles } from './fix-checks.ts';

const notesLimit = 20_000;

/** The agent's notes for the pull request body, rendered as text that leaves the machine. */
export async function agentNotes(path: string, edit: AnyEdit): Promise<string> {
  return outboundText(editNotes(edit, await changedFiles(path)), notesLimit);
}

/** The agent's `comment` intents, on the pull request it just opened, through the writer. */
export async function postCommentIntents(
  writer: Writer,
  number: number,
  edit: AnyEdit,
): Promise<void> {
  const writes = commentWrites({ number, head: '' }, edit, { command: 'stage:improve' }, {});
  if (writes.length > 0) await writer.write(writes);
}
