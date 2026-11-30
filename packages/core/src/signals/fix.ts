import type { FileSystem } from '../contracts/filesystem.ts';
import type { FileEdit, FixContext, Module, Rule } from '../contracts/module.ts';
import { isFixCommand, planCommands, type PlannedCommand } from './fix-commands.ts';
import type { Signal } from './signal.ts';

export interface FixResult {
  fingerprint: string;
  rule: string;
  status: 'fixed' | 'unfixable' | 'failed';
  detail?: string;
}

/** File edits to write, then commands to run in order once the edits are written. */
export interface FixPlan {
  edits: FileEdit[];
  commands: PlannedCommand[];
  results: FixResult[];
}

interface Pending {
  overlay: Map<string, string>;
  commands: Map<string, PlannedCommand>;
}

/** Applies fixes one after another on an overlay, so several fixes to one file compose. */
export async function planFixes(
  modules: Module[],
  signals: Signal[],
  context: FixContext,
): Promise<FixPlan> {
  const rules = new Map(modules.flatMap((module) => module.rules).map((rule) => [rule.id, rule]));
  const pending: Pending = { overlay: new Map(), commands: new Map() };
  const fs = overlayFs(context.fs, pending.overlay);
  const results: FixResult[] = [];
  for (const signal of signals)
    results.push(await fixOne(rules.get(signal.rule), signal, { ...context, fs }, pending));
  const edits = [...pending.overlay.entries()].map(([path, content]) => ({ path, content }));
  return { edits, commands: [...pending.commands.values()], results };
}

async function fixOne(
  rule: Rule | undefined,
  signal: Signal,
  context: FixContext,
  pending: Pending,
) {
  const base = { fingerprint: signal.fingerprint, rule: signal.rule };
  if (!rule?.fix) return { ...base, status: 'unfixable' } satisfies FixResult;
  try {
    const steps = await rule.fix(signal, context);
    if (steps.length === 0) return { ...base, status: 'unfixable' } satisfies FixResult;
    const edits = steps.filter((step): step is FileEdit => !isFixCommand(step));
    for (const edit of edits) pending.overlay.set(edit.path, edit.content);
    planCommands(pending.commands, signal.fingerprint, steps.filter(isFixCommand));
    return { ...base, status: 'fixed' } satisfies FixResult;
  } catch (error) {
    return {
      ...base,
      status: 'failed',
      detail: error instanceof Error ? error.message : String(error),
    } satisfies FixResult;
  }
}

function overlayFs(fs: FileSystem, overlay: ReadonlyMap<string, string>): FileSystem {
  return {
    read: async (path) => (overlay.has(path) ? overlay.get(path) : fs.read(path)),
    glob: async (pattern) => fs.glob(pattern),
  };
}

export function replaceLine(
  text: string,
  line: number,
  replace: (current: string) => string,
): string {
  const lines = text.split('\n');
  const index = line - 1;
  if (index < 0 || index >= lines.length) return text;
  lines[index] = replace(lines[index] ?? '');
  return lines.join('\n');
}
