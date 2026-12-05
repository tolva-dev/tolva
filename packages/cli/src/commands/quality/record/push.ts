import {
  repositorySubject,
  writeEffect,
  type Effect,
  type HistoryEntry,
  type Write,
} from '@tolva/core';
import { commitAuthor, type Forge } from '@tolva/forge';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import {
  appendHistory,
  fetchedHistory,
  fetchHistory,
  historyBranch,
  readHistory,
} from '../../../runtime/history/history-store.ts';
import { writeAccess } from '../../../runtime/writer/access.ts';
import { throwFailure, type Written } from '../../../runtime/writer/writer.ts';

/** How many times a history push is tried when others push the branch meanwhile. */
const historyAttempts = 3;

/**
 * Appends the entry to the history branch and pushes it, leasing on the branch as fetched. When
 * another recorder (CI, the daemon, a person) pushed first, the push is stale: the branch is
 * fetched again, the entry appended onto it anew, and the push tried again.
 */
export async function recordAndPush(
  context: CommandContext,
  forge: Forge,
  entry: HistoryEntry,
  attempt = 1,
): Promise<Effect[]> {
  const ref = await appendHistory(context.cwd, entry, commitAuthor(forge.identity));
  const record = await pushHistory(context, forge, ref);
  const recorded = { kind: 'record-history', target: historyBranch, applied: true, ref };
  if (record?.outcome === 'applied') return [recorded, writeEffect(record)];
  if (record?.outcome !== 'stale' || attempt >= historyAttempts)
    throw new CliError(`${historyBranch} was not pushed: ${record?.reason ?? 'no write was made'}`);
  await fetchHistory(context.cwd);
  if (await recordedAlready(context.cwd, entry)) return [];
  return recordAndPush(context, forge, entry, attempt + 1);
}

async function pushHistory(
  context: CommandContext,
  forge: Forge,
  commit: string,
): Promise<Written | undefined> {
  const { writer } = writeAccess(context, { tolva: forge });
  const records = await writer.write([await pushOf(context.cwd, commit)]);
  throwFailure(records);
  return records[0];
}

async function recordedAlready(root: string, entry: HistoryEntry): Promise<boolean> {
  return (await readHistory(root)).some((each) => each.commit === entry.commit);
}

async function pushOf(root: string, commit: string): Promise<Write> {
  return {
    kind: 'push',
    subject: repositorySubject,
    payload: { branch: historyBranch, commit, skipCi: true },
    expected: { ref: await fetchedHistory(root) },
    as: 'tolva',
    source: { command: 'quality:record' },
  };
}
