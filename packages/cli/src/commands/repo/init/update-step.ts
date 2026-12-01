import type { Effect, FileSystem } from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import type { WriteAccess } from '../../../runtime/writer/access.ts';
import { proposeInit } from './propose.ts';
import type { InitInvestigation, InitResult, InitUpdate } from './render.ts';
import type { RuntimeSuggestion } from './runtime-hints.ts';
import { updateBody } from './update-body.ts';
import { refreshRuntime } from './update.ts';

export const updateBranch = 'tolva/init-update';
const title = 'chore: refresh the recorded tolva setup';
const configPath = '.tolva/config.yml';

interface Updating {
  repo: string;
  fs: FileSystem;
  base: string;
  defaultBranch: string;
  runtime: RuntimeSuggestion;
  investigation?: InitInvestigation;
}

/** Refreshes the commented-out runtime setup of a repository set up already, as a pull request. */
export async function updateSetup(
  context: CommandContext,
  access: WriteAccess,
  updating: Updating,
): Promise<{ result: InitResult; effects: Effect[] }> {
  const { repo, fs, base, defaultBranch, runtime, investigation } = updating;
  const config = await fs.read(configPath);
  if (config === undefined)
    throw new CliError(`${configPath} is not on ${defaultBranch}; run repo:init first`);
  const refresh = refreshRuntime(config, runtime);
  const common = { branch: updateBranch, base: defaultBranch, files: [], alreadyOpen: false, repo };
  const result = (update: InitUpdate) => ({
    ...common,
    update,
    ...(investigation && { investigation }),
  });
  if (refresh.kind === 'unreadable')
    return { result: result({ added: [], unreadable: refresh.reason }), effects: [] };
  if (refresh.kind === 'unchanged') return { result: result({ added: [] }), effects: [] };
  const changes = [{ path: configPath, content: refresh.content }];
  const body = updateBody(refresh.added, investigation);
  const proposal = { base, defaultBranch, branch: updateBranch, title, body, changes };
  const { pullRequest, effects } = await proposeInit(context, access, proposal);
  return {
    result: { ...result({ added: refresh.added }), ...(pullRequest && { pullRequest }) },
    effects,
  };
}
