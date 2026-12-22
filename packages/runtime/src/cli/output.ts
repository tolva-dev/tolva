import type { Effect, Envelope } from '@tolva/core';
import type { Command, Outcome } from './command.ts';

export function render(command: Command, outcome: Outcome<unknown>, json: boolean): string {
  if (json) return JSON.stringify(toEnvelope(command, outcome), null, 2);
  if (outcome.output !== undefined) return outcome.output;
  return [command.render(outcome.result), renderEffects(outcome.effects)]
    .filter(Boolean)
    .join('\n\n');
}

export function toEnvelope(command: Command, outcome: Outcome<unknown>): Envelope {
  return {
    schema: schemaName(command),
    result: outcome.result,
    effects: outcome.effects,
    errors: [],
  };
}

export function schemaName(command: Command): string {
  const [category, name] = command.name.split(':');
  return `tolva.${category}.${name}/v1`;
}

function renderEffects(effects: Effect[]): string {
  if (effects.length === 0) return '';
  const lines = effects.map((effect) => {
    const state = effect.applied ? 'done' : 'planned';
    const ref = effect.ref ? ` (${effect.ref})` : '';
    return `  ${state.padEnd(9)}${effect.kind} ${effect.target}${ref}`;
  });
  return ['Effects:', ...lines].join('\n');
}
