import { redactSecrets, type CiJobLog } from '@tolva/core';
import type { ForgeView } from '@tolva/forge';
import { contextOf, detectedProviders, settingsOf, type ArtifactContext } from './ci-artifacts.ts';

/** A failing job's log as tolva hands it on: redacted, capped, and named after its CI. */
export interface FailedLog extends CiJobLog {
  provider: string;
}

export const maxFailedLogs = 10;
export const maxLogChars = 4 * 1024 * 1024;

/**
 * The full logs of the jobs behind the failing checks, from every detected CI that can read them;
 * a CI that fails to answer gives none. Secrets are masked before the text leaves this function.
 */
export async function ciFailedLogs(
  ctx: ArtifactContext,
  forge: Pick<ForgeView, 'api'> | undefined,
  sha: string,
  checks: readonly string[],
): Promise<FailedLog[]> {
  if (checks.length === 0) return [];
  const [providers, context] = await Promise.all([
    detectedProviders(ctx, 'failedLogs'),
    contextOf(ctx, forge, sha),
  ]);
  const read = providers.map(async (provider) => {
    const settings = settingsOf(ctx, provider);
    const logs = await provider.failedLogs({ ...context, settings, checks }).catch(() => []);
    return logs.map((log) => ({ ...log, provider: provider.id }));
  });
  const logs = (await Promise.all(read)).flat().slice(0, maxFailedLogs);
  return logs.map((log) => cleanLog(log, ctx.env));
}

/**
 * The log with secrets masked, cut to its last `limit` characters at a line start; the failing
 * steps' line ranges move with the cut, and a range cut away entirely is dropped.
 */
export function cleanLog<T extends CiJobLog>(
  log: T,
  env: Record<string, string | undefined>,
  limit = maxLogChars,
): T {
  const text = redactSecrets(log.text, env);
  if (text.length <= limit) return { ...log, text };
  const cut = text.indexOf('\n', text.length - limit - 1) + 1;
  const dropped = text.slice(0, cut).split('\n').length - 1;
  const steps = log.steps.map(({ lines, ...step }) => {
    if (!lines || lines.end <= dropped) return step;
    return {
      ...step,
      lines: { start: Math.max(1, lines.start - dropped), end: lines.end - dropped },
    };
  });
  return { ...log, steps, text: text.slice(cut) };
}
