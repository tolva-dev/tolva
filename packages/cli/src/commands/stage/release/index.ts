import { defaultChangelog, defaultTagPrefix, isVersion, type Effect } from '@tolva/core';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import { originForge } from '../../../runtime/forge/forge.ts';
import { pickAgents, type AgentPicker } from '../../../runtime/agents.ts';
import { defaultPolicy } from '../../../runtime/config/policy.ts';
import { fetchOrigin } from '../../../runtime/git/fetch.ts';
import { heldBy } from '../../../runtime/stage/hold.ts';
import { writeAccess } from '../../../runtime/writer/access.ts';
import type { ForgeFactory } from '../../quality/fix/index.ts';
import { propose, type Release } from './propose.ts';
import { publish } from './publish-run.ts';
import { repositoryWork, withSubjectLock } from '../../../runtime/locks/subject.ts';

export interface ReleaseView {
  outcome: 'published' | 'opened' | 'planned' | 'idle' | 'held' | 'stale' | 'refused' | 'waiting';
  detail: string;
  version?: string;
  url?: string;
}

/** `stage:release`: tag and release a merged candidate, else propose the next candidate. */
export function releaseCommand(
  forgeFor: ForgeFactory = originForge,
  agentsFor: AgentPicker = pickAgents,
) {
  const command: Command<ReleaseView> = {
    name: 'stage:release',
    aliases: ['release'],
    scope: 'forge',
    summary: 'Propose a release candidate from the merged changes, and release it once merged',
    options: { version: { type: 'string' } },
    run: (ctx) =>
      withSubjectLock(ctx.env, repositoryWork, forgeFor, (locked) =>
        release(ctx, locked, agentsFor),
      ),
    render: (view) => [`${view.outcome}: ${view.detail}`, view.url].filter(Boolean).join('\n'),
  };
  return command;
}

async function release(context: CommandContext, forgeFor: ForgeFactory, agentsFor: AgentPicker) {
  const override = versionOption(context.values.version);
  const tolva = await forgeFor(context.cwd, context.env);
  const ctx = await defaultPolicy(context, tolva);
  const { view: forge, writer } = writeAccess(ctx, { tolva });
  const held = await heldBy(forge);
  if (held) return outcomeOf({ outcome: 'held', detail: held });
  const policy = ctx.config.repo?.release ?? {};
  const base = await forge.defaultBranch();
  await fetchOrigin(ctx.cwd, [base], { env: ctx.env, tags: true });
  const run: Release = {
    ...{ ctx, forge, writer, agentsFor, override, base },
    prefix: policy.tagPrefix ?? defaultTagPrefix,
    changelog: policy.changelog ?? defaultChangelog,
    policy,
  };
  const published = await publish(run);
  return outcomeOf(...(published ?? (await propose(run))));
}

/** The view as a command result: waiting outcomes exit as waiting, the rest as done. */
export function outcomeOf(view: ReleaseView, effects: Effect[] = []) {
  const waits = ['held', 'stale', 'refused', 'waiting'].includes(view.outcome);
  return { result: view, effects, exitCode: waits ? exitCodes.waiting : exitCodes.ok };
}

export type Outcome = [ReleaseView, Effect[]?];

function versionOption(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value === 'string' && isVersion(value)) return value;
  throw new CliError('--version must be a semver version without a leading v, as 1.2.0');
}
