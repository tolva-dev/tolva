import type { RunEvent } from '@tolva/core';

const outcomes = ['ok', 'negative', 'error', 'waiting'];

type Summaries = { [K in RunEvent['kind']]?: (event: Extract<RunEvent, { kind: K }>) => string };

const summaries: Summaries = {
  'command/run': ({ payload }) => `${payload.command}: ${outcomes[payload.code] ?? payload.code}`,
  verdict: ({ payload }) => `${payload.status}: ${payload.verdict}`,
  finding: ({ payload }) =>
    `${payload.finding.effect} ${payload.finding.kind}: ${payload.finding.message}`,
  'decision/asked': ({ payload }) => `${payload.topic}: ${payload.question}`,
  'decision/answered': ({ payload }) => `${payload.author} answered ${payload.verb}`,
  'decision/resolved': ({ payload }) => `${payload.state} by ${payload.by}`,
  'indicator/value': ({ payload }) =>
    `${payload.indicator} = ${payload.value} (${payload.status ?? 'not judged'})`,
  'work/limited': ({ payload }) => `${payload.kind}: ${payload.reason}`,
  'pull/outcome': ({ payload }) => payload.outcome,
  'tradeoff/result': ({ payload }) => `${payload.class}, net ${payload.net}`,
  'recipe/result': ({ payload }) => `${payload.recipe}: ${payload.steps.length} steps`,
  'agent/report': ({ payload }) => `${payload.stage} ${payload.agent}: ${payload.outcome}`,
};

/** One line saying what an event recorded; the full payload is a click away. */
export function summaryOf(event: RunEvent): string {
  const summary = summaries[event.kind] as ((event: RunEvent) => string) | undefined;
  try {
    return summary
      ? summary(event)
      : Object.keys(event.payload ?? {})
          .slice(0, 4)
          .join(', ');
  } catch {
    return '';
  }
}
