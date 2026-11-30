import { agentReply } from '@tolva/core';
import type { AgentKind, AgentReply } from '@tolva/plugin';
import { z } from 'zod';
import { extractJson } from './json.ts';

export type CheckedReply<K extends AgentKind> = { reply: AgentReply<K> } | { violations: string };

/** Reads a kind's reply from an agent's message and validates it against the kind's schema. */
export function checkReply<K extends AgentKind>(kind: K, message: string): CheckedReply<K> {
  const json = extractJson(message);
  if (json === undefined) return { violations: 'The reply contains no JSON object.' };
  const parsed = agentReply(kind).safeParse(json);
  return parsed.success
    ? { reply: parsed.data as AgentReply<K> }
    : { violations: z.prettifyError(parsed.error) };
}
