import { outboundText, type IntentRules } from '@tolva/core';
import type { Forge } from '@tolva/forge';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { commentWrites } from '../../../runtime/edits/intents.ts';
import { editNotes } from '../../../runtime/edits/notes.ts';
import type { AnyEdit } from '../../../runtime/edits/outcome.ts';
import { intentRules } from '../../../runtime/config/intents.ts';
import { writeAccess } from '../../../runtime/writer/access.ts';
import { changedFiles } from './fix-checks.ts';

const notesLimit = 20_000;

/**
 * The agent's notes for the pull request body. The pull request is not opened through the writer
 * yet (#158), so the notes are rendered as text that leaves the machine here.
 */
export async function agentNotes(path: string, edit: AnyEdit, rules: IntentRules): Promise<string> {
  return outboundText(editNotes(edit, await changedFiles(path), rules), notesLimit);
}

/** The agent's `comment` intents, on the pull request it just opened, through the writer. */
export async function postCommentIntents(
  { ctx, forge }: { ctx: CommandContext; forge: Forge },
  number: number,
  edit: AnyEdit,
): Promise<void> {
  const call = { source: { command: 'stage:improve' }, rules: intentRules(ctx.config) };
  const writes = commentWrites({ number, head: '' }, edit, call, {});
  if (writes.length > 0) await writeAccess(ctx, { tolva: forge }).writer.write(writes);
}
