import type { Gate } from '@tolva/plugin';

/** What a gate says about itself: a status's description, else a check run's title. */
export function gateNote(gate: Gate): string | undefined {
  return gate.description ?? gate.title;
}
