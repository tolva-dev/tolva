import {
  costQueries,
  subjectText,
  type EventReader,
  type RunEvent,
  type WorkFacts,
} from '@tolva/core';

/** What the run log says about one repository's subjects, for the facts of its items. */
export interface RepoHistory {
  events: RunEvent[];
  /** The latest review risk per pull request. */
  risk: ReadonlyMap<number, NonNullable<WorkFacts['risk']>>;
  /** Per merge-train head, the pull requests whose latest Land run was queued behind it. */
  behind: ReadonlyMap<number, number[]>;
  /** When each command last ran on each subject, keyed `command subject`. */
  lastRun: ReadonlyMap<string, string>;
  /** Improve's score of the candidate its latest run chose. */
  improveScore?: number;
  /** The hotspot score of that candidate, when its signals are in a hotspot. */
  improveHotspot?: number;
}

/** The recent events of one repository, newest first, read once per pass. */
export function readHistory(read: EventReader | undefined, repo: string): RepoHistory {
  const events = read ? costQueries(repo).flatMap((query) => read(query)) : [];
  return historyOf(events.toSorted((a, b) => b.at.localeCompare(a.at)));
}

/** Pure: the facts the events give, each from the newest event that has it. */
export function historyOf(events: RunEvent[]): RepoHistory {
  const improve = latestScore(events, 'stage:improve');
  const hotspot = latestScore(events, 'stage:improve', 'hotspot');
  return {
    events,
    risk: risks(events),
    behind: trainBehind(events),
    lastRun: lastRuns(events),
    ...(improve !== undefined && { improveScore: improve }),
    ...(hotspot !== undefined && { improveHotspot: hotspot }),
  };
}

/** The `score` (or another number) in the result of the newest run of the command that chose something. */
function latestScore(
  events: readonly RunEvent[],
  command: string,
  key: 'score' | 'hotspot' = 'score',
): number | undefined {
  const runs = events.filter(
    (event) => event.kind === 'command/run' && event.payload.command === command,
  );
  const result = (event: RunEvent) =>
    (event.payload as { envelope?: { result?: Record<string, unknown> } | null }).envelope?.result;
  const chose = runs.find((event) => typeof result(event)?.score === 'number');
  const value = chose && result(chose)?.[key];
  return typeof value === 'number' ? value : undefined;
}

export function runKey(command: string, subject: string): string {
  return `${command} ${subject}`;
}

function risks(events: readonly RunEvent[]): Map<number, NonNullable<WorkFacts['risk']>> {
  const found = events.flatMap((event) => {
    if (event.kind !== 'agent/report' || event.payload.stage !== 'review') return [];
    const number = pullOf(event);
    const level = (event.payload.reports ?? []).map(riskLevel).find(Boolean);
    return level && number !== undefined ? [[number, level] as const] : [];
  });
  return new Map(found.toReversed());
}

function riskLevel(report: { result?: unknown }): NonNullable<WorkFacts['risk']> | undefined {
  const risk = (report.result as { risk?: { level?: unknown } | null } | undefined)?.risk;
  const level = risk?.level;
  return level === 'low' || level === 'medium' || level === 'high' ? level : undefined;
}

function trainBehind(events: readonly RunEvent[]): Map<number, number[]> {
  const latest = new Map(
    landRuns(events)
      .toReversed()
      .map((run) => [run.number, run.ahead] as const),
  );
  const heads = [...new Set([...latest.values()].flatMap((ahead) => ahead ?? []))];
  return new Map(
    heads.map((head) => [
      head,
      [...latest].flatMap(([n, ahead]) => (ahead === head ? [n] : [])).toSorted((a, b) => a - b),
    ]),
  );
}

function landRuns(events: readonly RunEvent[]): { number: number; ahead?: number }[] {
  return events.flatMap((event) => {
    if (event.kind !== 'command/run' || event.payload.command !== 'stage:land') return [];
    const number = pullOf(event);
    if (number === undefined) return [];
    const result = (event.payload.envelope as { result?: { ahead?: unknown } } | null)?.result;
    const ahead = typeof result?.ahead === 'number' ? result.ahead : undefined;
    return [{ number, ...(ahead !== undefined && { ahead }) }];
  });
}

function pullOf(event: RunEvent): number | undefined {
  return event.subject.kind === 'pull' ? event.subject.number : undefined;
}

function lastRuns(events: readonly RunEvent[]): Map<string, string> {
  const runs = events.flatMap((event) =>
    event.kind === 'command/run'
      ? [[runKey(event.payload.command, subjectText(event.subject)), event.at] as const]
      : [],
  );
  return new Map(runs.toReversed());
}
