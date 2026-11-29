import { newSignals, type DiffSignal } from '@tolva/core';
import type { ReportInput, Section } from './input.ts';
import { at, type Links } from '../../../../runtime/report/links.ts';
import { capped, more, plural, severityBadges } from '../../../../runtime/report/markdown.ts';

const maxRules = 20;
const maxPerRule = 10;

/** New signals grouped by rule, each linked to its line at the head. */
export function signalSection(input: ReportInput): Section {
  const groups = [...Map.groupBy(newSignals(input.quality), (signal) => signal.rule)];
  const total = groups.reduce((sum, [, signals]) => sum + signals.length, 0);
  const resolved = input.quality.resolved.length;
  return {
    status: total > 0 ? 'info' : 'pass',
    title: 'New signals',
    result: total > 0 ? `${total} new in ${plural(groups.length, 'rule')}` : 'none new',
    body: [
      ...(total === 0 ? ['The change adds no signals the base did not have.'] : []),
      ...groups.slice(0, maxRules).flatMap(([rule, signals]) => ruleLines(input, rule, signals)),
      ...more(groups.length - maxRules, 'rules'),
      ...(resolved > 0
        ? [
            '',
            `${plural(resolved, 'signal')} the base had ${resolved === 1 ? 'is' : 'are'} resolved.`,
          ]
        : []),
    ],
  };
}

function ruleLines(links: Links, rule: string, signals: DiffSignal[]): string[] {
  const heading = `**\`${rule}\`** · ${signals.length} · ${severityBadges[signals[0]?.severity ?? 'low']}`;
  const lines = capped(signals, maxPerRule, (signal) => signalLine(links, signal), 'in this rule');
  return [heading, '', ...lines, ''];
}

function signalLine(links: Links, signal: DiffSignal): string {
  const where = signal.location
    ? at(links, signal.location.path, signal.location.startLine)
    : `\`${signal.target.id}\``;
  return `- ${where} ${signal.message}`;
}
