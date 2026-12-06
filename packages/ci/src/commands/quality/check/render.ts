import type { CheckReport, DiffReport, Signal } from '@tolva/core';

type AnyReport = CheckReport | DiffReport;
type AnyAspect = AnyReport['aspects'][number];
type AnyIndicator = AnyAspect['indicators'][number];
type AnySignal = Signal & { diff?: 'new' | 'unchanged' | 'unknown' };

const shownSignals = 5;

export function renderReport(report: AnyReport): string {
  const header = 'base' in report ? `Compared with ${report.base}` : '';
  const aspects = report.aspects.map(renderAspect);
  const resolved = 'base' in report ? renderResolved(report.resolved) : '';
  const skipped = report.modules.flatMap((module) =>
    module.status === 'skipped'
      ? [`  ${module.id} (${module.reason})`]
      : (module.skippedProviders ?? []).map(
          (each) => `  ${module.id}: ${each.id} (${each.reason})`,
        ),
  );
  const modules = skipped.length > 0 ? ['Skipped modules:', ...skipped].join('\n') : '';
  const sections = [header, ...aspects, resolved, modules].filter(Boolean);
  return sections.length > (header ? 1 : 0) ? sections.join('\n\n') : 'No applicable modules.';
}

function renderAspect(aspect: AnyAspect): string {
  const indicators = aspect.indicators.flatMap(renderIndicator);
  return [`${aspect.id} (${aspect.weight})`, ...indicators].join('\n');
}

function renderIndicator(indicator: AnyIndicator): string[] {
  const tolerance = indicator.tolerance ?? '∞';
  const base = 'base' in indicator ? ` (base ${indicator.base ?? '-'})` : '';
  const head = [
    `  ${indicator.id.padEnd(40)}`,
    `${indicator.value}${base}`.padStart(4),
    `  drawdown ${indicator.drawdown}/${tolerance}`.padEnd(18),
    indicator.status,
  ].join('');
  const ordered = (indicator.signals as AnySignal[]).toSorted(
    (a, b) => Number(b.diff === 'new') - Number(a.diff === 'new'),
  );
  const more = ordered.length - shownSignals;
  const rest = more > 0 ? [`      … ${more} more (use --json)`] : [];
  return [head, ...ordered.slice(0, shownSignals).map((signal) => renderSignal(signal)), ...rest];
}

function renderResolved(signals: Signal[]): string {
  if (signals.length === 0) return '';
  const lines = signals.slice(0, shownSignals).map((signal) => renderSignal(signal, '- '));
  return [`Resolved (${signals.length})`, ...lines].join('\n');
}

function renderSignal(signal: AnySignal, mark = signal.diff === 'new' ? '+ ' : '  '): string {
  const where = signal.location
    ? `${signal.location.path}:${signal.location.startLine ?? 1}`
    : signal.target.id;
  return `    ${mark}${signal.severity.padEnd(7)}${where}  ${signal.message}  [${signal.fixable}]`;
}
