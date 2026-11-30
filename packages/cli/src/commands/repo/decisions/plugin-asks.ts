import type { Asker, AskInput, CheckReport, DecisionAsk } from '@tolva/core';
import { CliError, messageOf } from '../../../runtime/cli/errors.ts';
import type { Ask } from './asks.ts';

/** The decisions every registered asker wants on the measured base, in load order. */
export async function pluginAsks(askers: readonly Asker[], input: AskInput): Promise<Ask[]> {
  const lists = await Promise.all(askers.map((asker) => asksOf(asker, input)));
  return lists.flat();
}

/** What an asker reads of the base: its files, the check's indicators, and the history. */
export function askInput(fs: AskInput['fs'], report: CheckReport, records: AskInput['records']) {
  const indicators = report.aspects.flatMap((aspect) => aspect.indicators);
  return { fs, indicators, records } satisfies AskInput;
}

async function asksOf(asker: Asker, input: AskInput): Promise<Ask[]> {
  const asked = await Promise.resolve()
    .then(() => asker.ask(input))
    .catch((error: unknown) => {
      throw new CliError(`asker ${asker.id} failed: ${messageOf(error)}`);
    });
  return asked.map((each) => askOf(asker, each));
}

function askOf(asker: Asker, { subject, version, title, question, facts }: DecisionAsk): Ask {
  return {
    decision: { topic: asker.topic, subject, ...(version !== undefined && { version }) },
    title,
    question,
    context: facts.map((fact) => `- ${fact}`),
    asker,
  };
}
