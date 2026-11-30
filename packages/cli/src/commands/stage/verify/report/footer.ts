import { version } from '../../../../runtime/cli/version.ts';
import type { ReportInput } from './input.ts';
import { commitUrl } from '../../../../runtime/report/links.ts';

/** Which tolva and which policy judged the head, and how to judge it again. */
export function footer({ forge, policy, number }: ReportInput): string[] {
  const commit = policy.sha
    ? ` at [\`${policy.sha.slice(0, 7)}\`](${commitUrl(forge, policy.sha)})`
    : '';
  const rerun = `\`tolva stage:verify${number === undefined ? '' : ` ${number}`}\``;
  return [
    '---',
    '',
    `<sub>tolva ${version} · policy from \`${policy.ref}\`${commit} · re-run with ${rerun}</sub>`,
  ];
}
