import type { SuggestedSmokeCheck } from '@tolva/core';
import { messageOf } from '../../../runtime/cli/errors.ts';
import {
  commentedRuntime,
  enabledRuntime,
  runtimeBlock,
  type RuntimeBlock,
  type RuntimeEntries,
} from './runtime-block.ts';
import { runtimeLines, type RuntimeSuggestion } from './runtime-hints.ts';

/** What refreshing the recorded setup does to `.tolva/config.yml`. */
export type RuntimeRefresh =
  | { kind: 'refreshed'; content: string; added: string[] }
  | { kind: 'unchanged' }
  | { kind: 'unreadable'; reason: string };

/**
 * Pure: merges the fresh suggestion into the config's commented-out `verify.runtime` block. Only
 * comment lines of that block are rewritten; every line the owner uncommented stays where it is,
 * and what it enables is never suggested again. Without the block, one is appended.
 */
export function refreshRuntime(config: string, fresh: RuntimeSuggestion): RuntimeRefresh {
  try {
    return refreshed(config, fresh);
  } catch (error) {
    return { kind: 'unreadable', reason: messageOf(error) };
  }
}

function refreshed(config: string, fresh: RuntimeSuggestion): RuntimeRefresh {
  const lines = config.replace(/\n$/, '').split('\n');
  const block = runtimeBlock(lines);
  const region = block ? lines.slice(block.start, block.end) : [];
  const enabled = enabledRuntime(config);
  const previous = commentedRuntime(region);
  const added = newEntries(fresh, [previous, enabled]);
  if (!added.setup && added.smoke.length === 0) return { kind: 'unchanged' };
  const merged = mergedSuggestion(previous, added, enabled);
  const rendered = runtimeLines(merged, enabledKeys(enabled));
  const next = block ? replaced(lines, block, rendered) : [...lines, ...rendered];
  return { kind: 'refreshed', content: `${next.join('\n')}\n`, added: namesOf(added) };
}

/** The fresh entries neither suggested already nor enabled: the setup and smoke checks by command. */
function newEntries(fresh: RuntimeSuggestion, known: readonly RuntimeEntries[]): RuntimeEntries {
  const runs = new Set(known.flatMap((entries) => entries.smoke.map((check) => check.run)));
  const setup = known.some((entries) => entries.setup) ? undefined : fresh.setup;
  const smoke = fresh.smoke.filter((check) => !runs.has(check.run));
  const investigated = (fresh.investigated ?? []).filter((name) =>
    namesOf({ ...(setup && { setup }), smoke }).includes(name),
  );
  return { ...(setup && { setup }), smoke, investigated };
}

function mergedSuggestion(
  previous: RuntimeEntries,
  added: RuntimeEntries,
  enabled: RuntimeEntries,
): RuntimeSuggestion {
  const setup = enabled.setup ? undefined : (previous.setup ?? added.setup);
  const smoke = [...previous.smoke, ...added.smoke].filter(notIn(enabled.smoke));
  const investigated = [...(previous.investigated ?? []), ...(added.investigated ?? [])];
  const kept = investigated.filter((name) => namesOf({ setup, smoke }).includes(name));
  return { ...(setup && { setup }), smoke, ...(kept.length > 0 && { investigated: kept }) };
}

function replaced(lines: readonly string[], block: RuntimeBlock, rendered: string[]): string[] {
  const owned = lines.slice(block.start, block.end).filter((line) => !line.startsWith('#'));
  const [, ...withoutBlank] = rendered;
  return [...lines.slice(0, block.start), ...withoutBlank, ...owned, ...lines.slice(block.end)];
}

function enabledKeys({ setup, smoke }: RuntimeEntries): ('setup' | 'smoke')[] {
  return [...(setup ? ['setup' as const] : []), ...(smoke.length > 0 ? ['smoke' as const] : [])];
}

function notIn(checks: readonly SuggestedSmokeCheck[]) {
  return (check: SuggestedSmokeCheck) => !checks.some((each) => each.run === check.run);
}

function namesOf({ setup, smoke }: { setup?: string | undefined; smoke: SuggestedSmokeCheck[] }) {
  return [...(setup ? ['setup'] : []), ...smoke.map((check) => check.name)];
}
