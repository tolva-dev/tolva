import { lineFindingSpec, outputOf, signalOf, type Rule } from '@tolva/plugin';
import { hadolint } from './hadolint.ts';

/** hadolint checks the built-in rules already report: untagged and latest images, a root USER. */
const builtIn = new Set(['DL3006', 'DL3007', 'DL3002']);

export const hadolintFinding: Rule = {
  id: 'container/hadolint',
  summary: 'Dockerfile findings of hadolint, at the severity hadolint gives them',
  aspect: 'reliability',
  severity: 'medium',
  uses: [hadolint.id],
  brief:
    'Fix each Dockerfile finding the way the hadolint rule describes, keeping the image contents and behavior the same. Do not add hadolint ignore comments; when a finding is a false positive, leave it and say why in the pull request.',
  detect: (input) =>
    outputOf(input, hadolint)
      .filter((finding) => !builtIn.has(finding.code))
      .map((finding) => ({
        ...signalOf(hadolintFinding, 'container', {
          ...lineFindingSpec(finding),
          value: { code: finding.code },
          fixable: 'agent',
        }),
        severity: finding.severity,
      })),
};
