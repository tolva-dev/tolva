import type { AspectReport, CheckReport, IndicatorReport, Signal } from '@tolva/core';

const shownSignals = 5;

export function renderReport(report: CheckReport): string {
  const aspects = report.aspects.map(renderAspect);
  const skipped = report.modules
    .filter((module) => module.status === 'skipped')
    .map((module) => `  ${module.id} (${module.reason})`);
  const modules = skipped.length > 0 ? ['Skipped modules:', ...skipped].join('\n') : '';
  return [...aspects, modules].filter(Boolean).join('\n\n') || 'No applicable modules.';
}

function renderAspect(aspect: AspectReport): string {
  return [`${aspect.id} (${aspect.weight})`, ...aspect.indicators.flatMap(renderIndicator)].join(
    '\n',
  );
}

function renderIndicator(indicator: IndicatorReport): string[] {
  const tolerance = indicator.tolerance ?? '∞';
  const head = [
    `  ${indicator.id.padEnd(40)}`,
    String(indicator.value).padStart(4),
    `  drawdown ${indicator.drawdown}/${tolerance}`.padEnd(18),
    indicator.status,
  ].join('');
  const signals = indicator.signals.slice(0, shownSignals).map(renderSignal);
  const more = indicator.signals.length - shownSignals;
  return [head, ...signals, ...(more > 0 ? [`      … ${more} more (use --json)`] : [])];
}

function renderSignal(signal: Signal): string {
  const where = signal.location
    ? `${signal.location.path}:${signal.location.startLine ?? 1}`
    : signal.target.id;
  return `      ${signal.severity.padEnd(7)}${where}  ${signal.message}  [${signal.fixable}]`;
}
