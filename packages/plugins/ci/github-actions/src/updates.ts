import {
  pairedUpdates,
  type DependencyUpdate,
  type DependencyUpdateReader,
  type UpstreamTools,
} from '@tolva/core';

const use = /^(?:- )?uses: ?['"]?([\w.-]+\/[\w./-]+)@([^\s'"#]+)['"]?(?: +# ?(\S+))?/;

/** Actions bumped in workflows, preferring the version comment over the SHA, diffed on the forge. */
export const actionUpdates: DependencyUpdateReader = {
  ecosystem: 'github-actions',
  name: 'GitHub Actions',
  read: (file) =>
    /^\.github\/workflows\/[^/]+\.ya?ml$/.test(file.path)
      ? pairedUpdates(file, use, 'github-actions')
      : [],
  references: (name) => [`${name}@`],
  upstream: actionUpstream,
};

async function actionUpstream({ name, from, to }: DependencyUpdate, { compare }: UpstreamTools) {
  const [owner, repo] = name.split('/');
  const files = await compare(`${owner}/${repo}`, from, to).catch(() => undefined);
  const diff = files
    ? files.map((f) => `--- ${f.filename}\n${f.patch ?? '(binary or too large)'}`).join('\n')
    : 'compare failed';
  return { diff, notes: [], findings: [] };
}
