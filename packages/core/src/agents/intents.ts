import { agentKinds, type AgentKind, type Intent, type IntentKind } from '@tolva/plugin';

/** The intents a report may keep for its task's kind, and the ones dropped with why. */
export interface ScreenedIntents {
  kept: Intent[];
  dropped: DroppedIntent[];
}

export interface DroppedIntent {
  kind: IntentKind;
  reason: string;
}

/** Pure: drops every intent whose kind `agentKinds` does not allow for the task's kind. */
export function screenIntents(kind: AgentKind, intents: readonly Intent[]): ScreenedIntents {
  const allowed: readonly IntentKind[] = agentKinds[kind].intents;
  return {
    kept: intents.filter((intent) => allowed.includes(intent.kind)),
    dropped: intents
      .filter((intent) => !allowed.includes(intent.kind))
      .map((intent) => ({ kind: intent.kind, reason: `not allowed for ${kind}` })),
  };
}
