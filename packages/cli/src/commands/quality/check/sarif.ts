import type { CheckReport, DiffReport, Signal } from '@tolva/core';
import { version } from '../../../runtime/cli/version.ts';

const levels = { high: 'error', medium: 'warning', low: 'note' } as const;
const schema = 'https://json.schemastore.org/sarif-2.1.0.json';

interface Entry {
  aspect: string;
  indicator: { id: string; summary: string; status: string; signals: Signal[] };
}

export function toSarif(report: CheckReport | DiffReport): string {
  const indicators: Entry[] = report.aspects.flatMap((aspect) =>
    aspect.indicators.map((indicator) => ({ aspect: aspect.id, indicator })),
  );
  const driver = {
    name: 'tolva',
    version,
    informationUri: 'https://github.com/tolva-dev/tolva',
    rules: indicators.map(({ indicator }) => ({
      id: indicator.id,
      shortDescription: { text: indicator.summary },
    })),
  };
  const results = indicators.flatMap(({ aspect, indicator }) =>
    indicator.signals.map((signal) => toResult(signal, aspect, indicator.status)),
  );
  const sarif = { $schema: schema, version: '2.1.0', runs: [{ tool: { driver }, results }] };
  return JSON.stringify(sarif, null, 2);
}

function toResult(signal: Signal & { diff?: string }, aspect: string, indicatorStatus: string) {
  return {
    ruleId: signal.rule,
    level: levels[signal.severity],
    message: { text: signal.message },
    locations: signal.location ? [physicalLocation(signal.location)] : [],
    partialFingerprints: { tolva: signal.fingerprint },
    ...(signal.diff && signal.diff !== 'unknown' && { baselineState: signal.diff }),
    properties: { module: signal.module, aspect, indicatorStatus, fixable: signal.fixable },
  };
}

function physicalLocation(location: NonNullable<Signal['location']>) {
  const region = {
    startLine: location.startLine ?? 1,
    ...(location.endLine && { endLine: location.endLine }),
  };
  return { physicalLocation: { artifactLocation: { uri: location.path }, region } };
}
