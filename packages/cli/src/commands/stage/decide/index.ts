import {
  answerCommand,
  outcomeOf,
  usage,
  type AnswerOutcome,
  writeEffect,
  type Effect,
  type Resolution,
  type WriteOf,
} from '@tolva/core';
import {
  exitCodes,
  type Command,
  type CommandContext,
  type ExitCode,
} from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import { personForge } from '../../../runtime/forge/forge.ts';
import { loadRegistry } from '../../../runtime/plugins.ts';
import { defaultPolicy } from '../../../runtime/config/policy.ts';
import type { ForgeFactory } from '../land/index.ts';
import { writeAccess, type WriteAccess } from '../../../runtime/writer/access.ts';
import { throwFailure, type Written } from '../../../runtime/writer/writer.ts';
import { renderDecide } from './render.ts';
import { openDecision, type OpenDecision } from './subject.ts';

export interface DecideResult {
  number: number;
  topic: string;
  /** The `/tolva …` line posted as the person, or that would be on `--dry-run`. */
  command: string;
  url?: string;
  /** What the decision came to on the re-read after posting. */
  resolution?: Resolution;
  outcome?: AnswerOutcome;
}

const usageLine =
  'usage: tolva stage:decide <pull request or issue number> <verb> [argument] [reason…]';

export function decideCommand(forgeFor: ForgeFactory = personForge) {
  const command: Command<DecideResult> = {
    name: 'stage:decide',
    aliases: ['decide'],
    scope: 'forge',
    summary: 'Answer an open decision as yourself, by posting its /tolva command',
    options: {},
    run: (ctx) => decide(ctx, forgeFor),
    render: renderDecide,
  };
  return command;
}

async function decide(context: CommandContext, forgeFor: ForgeFactory) {
  const [raw, verb, ...words] = context.positionals;
  const number = Number(raw);
  if (!Number.isInteger(number) || number <= 0 || !verb) throw new CliError(usageLine);
  const person = await forgeFor(context.cwd, context.env);
  const ctx = await defaultPolicy(context, person);
  const access = writeAccess(ctx, { person });
  const open = await openDecision(access.view, number, (await loadRegistry(ctx)).topics);
  const planned = { number, topic: open.topic.id, command: commandFor(open, number, verb, words) };
  return post(ctx, access, open, planned);
}

async function post(
  ctx: CommandContext,
  access: WriteAccess,
  open: OpenDecision,
  planned: DecideResult,
) {
  const [record] = await access.writer.write([answerWrite(open, planned.command)]);
  if (!record) throw new CliError('the answer was not written');
  if (record.outcome === 'dry-run') return outcome(planned, [writeEffect(record)], exitCodes.ok);
  const url = postedUrl(record);
  const { answers, resolution, events } = await open.read();
  events.forEach(ctx.events.record);
  const command = record.write.kind === 'answer' ? record.write.payload.body : planned.command;
  const answered = outcomeOf(answers, command);
  const result = { ...planned, command, url, resolution, outcome: answered };
  return outcome(result, [writeEffect(record)], exitCodeOf(answered));
}

/** The answer as the person, bound to the decision's version. */
function answerWrite(open: OpenDecision, body: string): WriteOf<'answer'> {
  const { subject, expected } = open;
  const source = { command: 'stage:decide', action: open.topic.id };
  return { kind: 'answer', subject, payload: { body }, expected, as: 'person', source };
}

/** The posted comment's URL; a write that was not posted fails the command. */
function postedUrl(record: Written): string {
  throwFailure([record]);
  if (record.outcome !== 'applied')
    throw new CliError(`the answer was not posted (${record.outcome}: ${record.reason ?? ''})`);
  return record.ref ?? '';
}

function commandFor(open: OpenDecision, number: number, verb: string, words: string[]): string {
  const command = answerCommand(open.topic, verb, words);
  if (command) return command;
  const options = usage(open.topic, 'argument');
  throw new CliError(`${verb} answers no ${open.topic.id} decision on #${number}; use ${options}`);
}

function exitCodeOf(answered: AnswerOutcome): ExitCode {
  if (!answered) return exitCodes.waiting;
  return answered.counted ? exitCodes.ok : exitCodes.negative;
}

function outcome(result: DecideResult, effects: Effect[], exitCode: ExitCode) {
  return { result, effects, exitCode };
}
