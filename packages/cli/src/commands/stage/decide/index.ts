import {
  answerCommand,
  outcomeOf,
  usage,
  type AnswerOutcome,
  type Effect,
  type Resolution,
} from '@tolva/core';
import type { Forge } from '@tolva/forge';
import {
  exitCodes,
  type Command,
  type CommandContext,
  type ExitCode,
} from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import { personForge } from '../../../runtime/forge/forge.ts';
import type { ForgeFactory } from '../land/index.ts';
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

async function decide(ctx: CommandContext, forgeFor: ForgeFactory) {
  const [raw, verb, ...words] = ctx.positionals;
  const number = Number(raw);
  if (!Number.isInteger(number) || number <= 0 || !verb) throw new CliError(usageLine);
  const forge = await forgeFor(ctx.cwd, ctx.env);
  const open = await openDecision(forge, number);
  const command = commandFor(open, number, verb, words);
  const planned = { number, topic: open.topic.id, command };
  if (ctx.dryRun) return outcome(planned, [answerEffect(number, false)], exitCodes.ok);
  return post(ctx, forge, open, planned);
}

async function post(ctx: CommandContext, forge: Forge, open: OpenDecision, planned: DecideResult) {
  const url = await forge.comment(planned.number, planned.command);
  const { answers, resolution, events } = await open.read();
  events.forEach(ctx.events.record);
  const answered = outcomeOf(answers, planned.command);
  const result = { ...planned, url, resolution, outcome: answered };
  return outcome(result, [answerEffect(planned.number, true, url)], exitCodeOf(answered));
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

function answerEffect(number: number, applied: boolean, ref?: string): Effect {
  return { kind: 'answer', target: `#${number}`, applied, ...(ref && { ref }) };
}

function outcome(result: DecideResult, effects: Effect[], exitCode: ExitCode) {
  return { result, effects, exitCode };
}
