import type { ProducerRecord } from '@tolva/core';
import type { MeasureResult } from './index.ts';

export function renderMeasure({ out, manifest }: MeasureResult): string {
  const lines = manifest.producers.map(producerLine);
  return [`Measured ${manifest.commit.slice(0, 7)} into ${out}`, ...lines].join('\n');
}

function producerLine(record: ProducerRecord): string {
  const version = record.version ? ` ${record.version}` : '';
  const outcome =
    record.status === 'ran' ? `ran in ${record.durationMs}ms` : `skipped: ${record.reason ?? ''}`;
  return `  ${record.side.padEnd(10)} ${record.id}${version}: ${outcome}`;
}
