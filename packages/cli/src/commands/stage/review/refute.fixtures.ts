/** A refuter's reply in the agent-report shape, as a fake agent sends it. */
export function refuteReply(verdict: 'confirmed' | 'refuted', reason: string): string {
  return JSON.stringify({
    status: 'done',
    summary: reason,
    result: { verdict, reason },
    changes: [],
    blockers: [],
    intents: [],
  });
}
