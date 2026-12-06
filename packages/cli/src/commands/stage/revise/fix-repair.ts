import { join } from 'node:path';
import { writeLogFiles } from '@tolva/runtime/forge/ci-log-files.ts';
import { git } from '@tolva/runtime/git/git.ts';
import { repairByAgent } from './agent-edits.ts';
import { runTests } from './agent-repair.ts';
import type { Preparing, PushOutcome } from './push.ts';
import type { RepairInputs } from './repair-inputs.ts';
import { commitChanges, headOf, shell } from './worktree-git.ts';

/**
 * Runs the fix commands, then hands every failing check to the agent with the fixes' output and
 * diff, the test output, and the CI job logs; `revise.test`, when set, gates the result.
 */
export async function runFixes(
  path: string,
  settings: Preparing,
): Promise<PushOutcome | undefined> {
  const start = await headOf(path);
  const fixOutput = await fixCommands(path, settings.fix);
  await commitChanges(path, 'fix: apply tolva revise fixes', settings.author);
  const failure = await repair(path, settings, { start, fixOutput });
  if (failure) return failure;
  await commitChanges(path, 'fix: repair failing checks', settings.author);
  if ((await headOf(path)) === start)
    return { outcome: 'unchanged', detail: 'the fixes changed nothing' };
  return undefined;
}

/** Each fix command's output; one that fails does not stop the rest, and its output says so. */
async function fixCommands(path: string, commands: readonly string[]): Promise<string> {
  const outputs: string[] = [];
  for (const command of commands) outputs.push(await fixCommand(path, command));
  return outputs.join('\n');
}

function fixCommand(path: string, command: string): Promise<string> {
  return shell(path, command).then(
    ({ stdout, stderr }) => `$ ${command}\n${stdout}${stderr}`,
    (error: { stdout?: string; stderr?: string; code?: number }) =>
      `$ ${command}\n${error.stdout ?? ''}${error.stderr ?? ''}(exit ${error.code ?? 'error'})`,
  );
}

async function repair(
  path: string,
  settings: Preparing,
  fixes: { start: string; fixOutput: string },
): Promise<PushOutcome | undefined> {
  const { test, agent } = settings;
  const tests = test ? await runTests(path, test) : undefined;
  if (!agent)
    return tests && !tests.ok
      ? { outcome: 'unfixed', detail: 'the tests still fail and no agent is available' }
      : undefined;
  const inputs = await repairInputs(path, settings, fixes, tests);
  settings.read.push(
    ...inputs.logs.checks.filter((check) => check.file).map((check) => check.name),
  );
  const repaired = await repairByAgent(path, agent, settings, inputs);
  settings.edits.push(repaired.record);
  return repaired.failure;
}

async function repairInputs(
  path: string,
  settings: Preparing,
  { start, fixOutput }: { start: string; fixOutput: string },
  tests: RepairInputs['tests'],
): Promise<RepairInputs> {
  const logDir = join(settings.scratch, 'ci-logs');
  const head = settings.revision.head;
  const logs = await writeLogFiles(logDir, head, settings.checks, settings.logs);
  const fixDiff = await git(path, ['diff', '--no-color', start, 'HEAD']);
  return { logs, fixOutput, fixDiff, ...(logs.index && { logDir }), ...(tests && { tests }) };
}
