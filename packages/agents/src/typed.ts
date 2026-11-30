import type { Agent, AgentResult, AgentPrompt } from './agent.ts';
import { extractJson } from './json.ts';

/** Turns a parsed reply into a value, or says what is wrong with it. */
export type Validate<T> = (value: unknown) => { value: T } | { error: string };

export type TypedResult<T> =
  | { ok: true; value: T; results: AgentResult[] }
  | { ok: false; error: string; results: AgentResult[] };

export const defaultRounds = 2;

/**
 * Asks for a typed JSON reply and sends schema violations back to the same session, up to `rounds`
 * replies; a reply that still does not fit hands back as an error rather than spending more time.
 *
 * @deprecated Send an agent task with `runTask` and read its report; the calls still here move over
 * in #137 and #138.
 */
export async function askTyped<T>(
  agent: Agent,
  task: AgentPrompt,
  validate: Validate<T>,
  rounds = defaultRounds,
): Promise<TypedResult<T>> {
  return attempt({ agent, task, validate, rounds }, task, []);
}

async function attempt<T>(
  call: { agent: Agent; task: AgentPrompt; validate: Validate<T>; rounds: number },
  current: AgentPrompt,
  earlier: AgentResult[],
): Promise<TypedResult<T>> {
  const result = await call.agent.run(current);
  const results = [...earlier, result];
  if (!result.ok) return { ok: false, error: result.error ?? 'the agent failed', results };
  const checked = call.validate(extractJson(result.message));
  if ('value' in checked) return { ok: true, value: checked.value, results };
  if (results.length >= call.rounds)
    return {
      ok: false,
      error: `the reply did not match the schema after ${results.length} rounds: ${checked.error}`,
      results,
    };
  return attempt(call, followUp(call.task, result, checked.error), results);
}

function followUp(task: AgentPrompt, previous: AgentResult, violations: string): AgentPrompt {
  const correction = `Your reply did not match the required JSON:\n${violations}\nReply again with only the corrected JSON object.`;
  if (previous.session) return { ...task, session: previous.session, prompt: correction };
  return {
    ...task,
    prompt: `${task.prompt}\n\nYour previous reply was:\n${previous.message.slice(0, 4000)}\n\n${correction}`,
  };
}
