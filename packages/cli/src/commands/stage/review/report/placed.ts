import { reviewFindingFingerprint, type FindingEffect, type ModelFinding } from '@tolva/core';
import { at, type Links } from '../../../../runtime/report/links.ts';
import type { ReviewReportInput } from './input.ts';

/** A confirmed finding, with where it is posted and how the verdict judged it. */
export interface Placed {
  finding: ModelFinding;
  fingerprint: string;
  effect: FindingEffect;
  /** tolva's own finding on an added line, so it is posted as a line comment. */
  inline: boolean;
  /** The external reviewer that reported it; tolva's own findings have none. */
  reviewer?: string;
}

const names: Record<string, string> = { coderabbit: 'CodeRabbit' };

export function placed(input: ReviewReportInput): Placed[] {
  const added = new Map(input.files.map((file) => [file.path, new Set(file.addedLines)]));
  const onAdded = ({ path, line }: ModelFinding) =>
    line !== undefined && (added.get(path)?.has(line) ?? false);
  return input.outcome.findings.map((finding) => judged(input, finding, onAdded(finding)));
}

/** Findings external reviewers reported that the refuter did not disprove. */
export function externalPlaced(input: ReviewReportInput): Placed[] {
  return input.external.flatMap((outcome) =>
    outcome.findings.map((finding) => ({
      ...judged(input, finding, false),
      reviewer: reviewerName(outcome.reviewer),
    })),
  );
}

export function reviewerName(reviewer: string): string {
  return names[reviewer] ?? reviewer;
}

export function fingerprintOf({ path, title }: ModelFinding): string {
  return reviewFindingFingerprint(path, title);
}

/** A link into the head, or plain code for places outside the repository such as `upstream:`. */
export function where(links: Links, path: string, line?: number): string {
  if (!path.startsWith('upstream:')) return at(links, path, line);
  return `\`${line === undefined ? path : `${path}:${line}`}\``;
}

/** The accept command when the finding needs a person, otherwise the fingerprint to copy. */
export function answer({ fingerprint, effect }: Pick<Placed, 'fingerprint' | 'effect'>): string {
  return effect === 'inform' ? `\`${fingerprint}\`` : `\`/tolva accept ${fingerprint}\``;
}

function judged(input: ReviewReportInput, finding: ModelFinding, inline: boolean): Placed {
  const print = fingerprintOf(finding);
  const effect = input.judged.find((each) => each.fingerprint === print)?.effect ?? 'inform';
  return { finding, fingerprint: print, effect, inline };
}
