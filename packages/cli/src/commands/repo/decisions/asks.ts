import {
  breachTopic,
  type Asker,
  type CheckReport,
  type Decision,
  type IndicatorReport,
  type Module,
  type Rule,
  type Signal,
} from '@tolva/core';

/** A decision code wants to ask in an issue, with the text people read. */
export interface Ask {
  decision: Decision;
  title: string;
  question: string;
  /** Facts behind the question, one Markdown line each. */
  context: string[];
  /** The plugin asker that wants it, whose effect applies the chosen option. */
  asker?: Asker;
}

/** One `breach` decision per indicator in breach that no rule can fix. */
export function breachAsks(report: CheckReport, modules: readonly Module[]): Ask[] {
  const rules = new Map(modules.flatMap((module) => module.rules.map((rule) => [rule.id, rule])));
  return report.aspects
    .flatMap((aspect) => aspect.indicators)
    .filter((indicator) => indicator.status === 'breach')
    .filter((indicator) => !indicator.signals.some((signal) => canFix(signal, rules)))
    .map(breachAsk);
}

/** A signal some rule can fix: a deterministic fix, or a brief an agent follows. */
function canFix(signal: Signal, rules: ReadonlyMap<string, Rule>): boolean {
  const rule = rules.get(signal.rule);
  if (signal.fixable === 'deterministic') return Boolean(rule?.fix);
  if (signal.fixable === 'agent') return Boolean(rule?.brief);
  return false;
}

function breachAsk(indicator: IndicatorReport): Ask {
  const { id, summary, value, unit } = indicator;
  return {
    decision: {
      topic: breachTopic.id,
      subject: { kind: 'indicator', id },
      version: String(value),
    },
    title: `Decision: ${id} is in breach`,
    question:
      `\`${id}\` (${summary}) is in breach at ${value} ${unit}, and no rule can fix it. ` +
      'Accept the value, hold tolva, or wait?',
    context: breachContext(indicator),
  };
}

function breachContext({ best, drawdown, tolerance, trend, unit, signals }: IndicatorReport) {
  return [
    `- Best value: ${best} ${unit}`,
    `- Drawdown: ${drawdown} against a tolerance of ${tolerance ?? 'none'}`,
    `- Trend: ${trend ? trend.heading : 'not enough history'}`,
    `- Signals: ${signals.length}, none of them fixable by a rule`,
  ];
}
