import type { PackOutcome, ReleaseCheck } from '@tolva/core';

/** One line on a release candidate: its version, what it is compared with, and its package smoke. */
export function releaseLines(release: ReleaseCheck | undefined): string[] {
  if (!release) return [];
  const since = release.since ? `compared with \`${release.since}\`` : 'a first release';
  const pack = release.pack.length > 0 ? release.pack.map(packText).join(', ') : 'none applies';
  return [`Release candidate **${release.version}**, ${since} · package smoke: ${pack}`, ''];
}

function packText({ id, status, reason }: PackOutcome): string {
  return status === 'pass' ? `\`${id}\` pass` : `\`${id}\` ${status} (${reason ?? ''})`;
}
