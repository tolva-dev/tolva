import { repositorySubject, writeEffect, type Effect, type Write } from '@tolva/core';
import type { Forge } from '@tolva/forge';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import { fetchedHistory, historyBranch } from '../../../runtime/history/history-store.ts';
import { writeAccess } from '../../../runtime/writer/access.ts';
import { throwFailure } from '../../../runtime/writer/writer.ts';

/** Pushes the recorded history commit through the writer, leasing on the branch as fetched. */
export async function historyWrite(
  context: CommandContext,
  forge: Forge,
  commit: string,
): Promise<Effect> {
  const { writer } = writeAccess(context, { tolva: forge });
  const records = await writer.write([await pushOf(context.cwd, commit)]);
  throwFailure(records);
  const [record] = records;
  if (record?.outcome !== 'applied')
    throw new CliError(`${historyBranch} was not pushed: ${record?.reason ?? 'no write was made'}`);
  return writeEffect(record);
}

async function pushOf(root: string, commit: string): Promise<Write> {
  return {
    kind: 'push',
    subject: repositorySubject,
    payload: { branch: historyBranch, commit },
    expected: { ref: await fetchedHistory(root) },
    as: 'tolva',
    source: { command: 'quality:record' },
  };
}
