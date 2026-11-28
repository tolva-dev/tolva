import type { CheckReport, IndicatorReport, Signal } from '@tolva/core';
import { version } from '../../version.ts';

const levels = { high: 'error', medium: 'warning', low: 'note' } as const;
const schema = 'https://json.schemastore.org/sarif-2.1.0.json';

export function toSarif(report: CheckReport): string {
  const indicators = report.aspects.flatMap((aspect) =>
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
    indicator.signals.map((signal) => toResult(signal, aspect, indicator)),
  );
  const sarif = { $schema: schema, version: '2.1.0', runs: [{ tool: { driver }, results }] };
  return JSON.stringify(sarif, null, 2);
}

function toResult(signal: Signal, aspect: string, indicator: IndicatorReport) {
  return {
    ruleId: signal.rule,
    level: levels[signal.severity],
    message: { text: signal.message },
    locations: signal.location ? [physicalLocation(signal.location)] : [],
    partialFingerprints: { tolva: signal.fingerprint },
    properties: {
      module: signal.module,
      aspect,
      indicatorStatus: indicator.status,
      fixable: signal.fixable,
    },
  };
}

function physicalLocation(location: NonNullable<Signal['location']>) {
  const region = {
    startLine: location.startLine ?? 1,
    ...(location.endLine && { endLine: location.endLine }),
  };
  return { physicalLocation: { artifactLocation: { uri: location.path }, region } };
}
