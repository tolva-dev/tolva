import type { FeatureChange, FeatureOutcome, LostEvidence } from '@tolva/core';
import type { ReportInput, Section } from './input.ts';
import { at, type Links } from '../../../../runtime/report/links.ts';

export function featureSection(input: ReportInput): Section {
  const { features } = input.outcome;
  if (!features)
    return {
      status: 'none',
      title: 'Features',
      result: 'not checked',
      body: ['No feature files to compare.'],
    };
  const lines = [
    ...features.lostEvidence.map((lost) => lostLine(input, lost)),
    ...features.changes.map(changeLine),
  ];
  return {
    status: features.status === 'fail' ? 'fail' : lines.length > 0 ? 'info' : 'pass',
    title: 'Features',
    result: featureResult(features),
    body: lines.length > 0 ? lines : ['No feature or its evidence changed.'],
  };
}

function lostLine(links: Links, lost: LostEvidence): string {
  return `- ${at(links, lost.path)} lost ${lost.removed} test(s) backing invariant \`${lost.feature}\``;
}

function changeLine(change: FeatureChange): string {
  const what =
    change.kind === 'status'
      ? `${change.from} → ${change.to}`
      : change.kind === 'added'
        ? `added as ${change.to}`
        : change.kind;
  return `- \`${change.id}\`: ${what}`;
}

function ownerText({ gated, needsOwner }: FeatureOutcome): string {
  if (gated) return ' for the owner to decide';
  return needsOwner ? ' for the owner' : '';
}

function featureResult(features: FeatureOutcome): string {
  const parts = [
    ...(features.lostEvidence.length > 0
      ? [`evidence removed for ${features.lostEvidence.length} invariant(s)`]
      : []),
    ...(features.changes.length > 0
      ? [`${features.changes.length} change(s)${ownerText(features)}`]
      : []),
  ];
  return parts.length === 0 ? 'pass' : parts.join(', ');
}
