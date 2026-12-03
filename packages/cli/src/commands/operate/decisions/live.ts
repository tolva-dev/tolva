import { topicOf, type PendingDecision, type Topic } from '@tolva/core';
import type { ForgeView } from '@tolva/forge';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { CliError, messageOf } from '../../../runtime/cli/errors.ts';
import { openDecision, type OpenDecision } from '../../stage/decide/subject.ts';
import { repositoryRoot } from '../repository-root.ts';

/** An option the owner can answer with, as `stage:decide <number> <verb> [argument] [reason…]`. */
export interface Choice {
  verb: string;
  /** Whether the first word after the verb is the option's argument. */
  argument: boolean;
  summary?: string;
}

/** A pending decision as the forge has it now; `unchecked` when the forge could not be read. */
export interface OpenEntry extends PendingDecision {
  live: 'open' | 'unchecked';
  choices: Choice[];
  note?: string;
}

export type ViewFactory = (
  root: string,
  env: Record<string, string | undefined>,
) => Promise<ForgeView>;

type Check = (pending: PendingDecision) => Promise<OpenEntry[]>;

/**
 * Keeps the pending decisions the forge still asks: the subject is open, a verdict's head is the
 * one it was asked for, and no answer resolved it yet. One forge is opened per repository.
 */
export async function liveDecisions(
  ctx: CommandContext,
  pending: readonly PendingDecision[],
  viewFor: ViewFactory,
  topics: readonly Topic[],
): Promise<OpenEntry[]> {
  const views = new Map<string, Promise<ForgeView>>();
  const view = (repo: string) =>
    views.get(repo) ?? cache(views, repo, openView(ctx, repo, viewFor));
  const check: Check = (each) =>
    view(each.repo)
      .then((forge) => stillOpen(forge, each, topics))
      .catch((error: unknown) => [unchecked(each, topics, messageOf(error))]);
  return (await Promise.all(pending.map(check))).flat();
}

async function stillOpen(forge: ForgeView, pending: PendingDecision, topics: readonly Topic[]) {
  const open = await openDecision(forge, pending.number, topics).catch((error: unknown) => {
    if (error instanceof CliError) return undefined;
    throw error;
  });
  if (!open || !(await asksStill(open, pending))) return [];
  return [{ ...pending, live: 'open' as const, choices: choicesOf(open.topic) }];
}

async function asksStill(open: OpenDecision, pending: PendingDecision): Promise<boolean> {
  const head = open.expected.head;
  if (open.topic.id !== pending.topic) return false;
  if (head && pending.version && head !== pending.version) return false;
  return (await open.read()).resolution.state === 'open';
}

async function openView(ctx: CommandContext, repo: string, viewFor: ViewFactory) {
  const root = await repositoryRoot(ctx, repo);
  if (!root) throw new CliError(`no clone of ${repo}; the daemon makes one`);
  return viewFor(root.root, ctx.env);
}

function unchecked(pending: PendingDecision, topics: readonly Topic[], note: string): OpenEntry {
  const topic = topicOf(pending.topic, topics);
  const choices = topic
    ? choicesOf(topic)
    : pending.options.map((verb) => ({ verb, argument: false }));
  return { ...pending, live: 'unchecked', choices, note };
}

function choicesOf(topic: Topic): Choice[] {
  return topic.options.map(({ verb, argument, summary }) => ({
    verb,
    argument: Boolean(argument),
    ...(summary !== undefined && { summary }),
  }));
}

function cache<T>(map: Map<string, T>, key: string, value: T): T {
  map.set(key, value);
  return value;
}
