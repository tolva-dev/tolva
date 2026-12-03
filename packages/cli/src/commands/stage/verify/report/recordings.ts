import type { CaseResult } from '@tolva/core';
import { capped } from '../../../../runtime/report/markdown.ts';

/** Where each result on either side was kept, head first. */
export function caseRecordings(
  results: readonly { head: CaseResult; base?: CaseResult | undefined }[],
): string[] {
  return results.flatMap(({ head, base }) => [head.recording ?? [], base?.recording ?? []].flat());
}

/**
 * The lines naming a section's recordings, after its table: they stay on the machine that ran
 * them, so the report names them by their path in its recordings directory.
 */
export function recordingLines(recordings: readonly string[]): string[] {
  if (recordings.length === 0) return [];
  const verification = recordings[0]?.split('/').slice(0, 4).join('/') ?? '';
  const runs = recordings.map((path) => path.slice(verification.length + 1));
  return [
    '',
    `Recordings (stdout, stderr, declared files) are kept on the machine that verified, under \`${verification}/\` in its recordings directory, for the run log's retention:`,
    '',
    ...capped(runs, maxListed, (run) => `- \`${run}\``, 'recording(s)'),
  ];
}

const maxListed = 20;
