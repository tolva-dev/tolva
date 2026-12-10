import { outputOf, signalOf, type Rule, type Signal } from '@tolva/core';
import { gitlabCiConfig, lineOf, type GitLabCiConfig } from './config.ts';

type Include = Record<string, unknown>;

const commitSha = /^[0-9a-f]{40}$/;
const exactVersion = /^v?\d+\.\d+\.\d+(?:[-+][\w.]+)?$/;

export const gitlabUnpinnedInclude: Rule = {
  id: 'ci/gitlab-unpinned-include',
  summary:
    'GitLab CI includes from other projects, URLs, or components that can change under the pipeline',
  aspect: 'security',
  severity: 'medium',
  uses: [gitlabCiConfig.id],
  brief:
    'Pin each flagged include in .gitlab-ci.yml: a project include to a commit SHA in `ref`, a remote include with an `integrity` hash, a component to an exact version or commit SHA. Keep the same files and inputs.',
  detect: (input) => {
    const config = outputOf(input, gitlabCiConfig);
    return config ? includesOf(config.document).flatMap((each) => unpinned(config, each)) : [];
  },
};

function includesOf(document: Record<string, unknown> | undefined): Include[] {
  const include = document?.include;
  const entries = Array.isArray(include) ? include : include === undefined ? [] : [include];
  return entries.map((entry) =>
    typeof entry === 'string' ? { [/^https?:/.test(entry) ? 'remote' : 'local']: entry } : entry,
  );
}

function unpinned(config: GitLabCiConfig, include: Include): Signal[] {
  const reason = reasonOf(include);
  if (!reason) return [];
  const source = String(include.project ?? include.remote ?? include.component);
  return [
    signalOf(gitlabUnpinnedInclude, 'gitlab-ci', {
      target: { kind: 'file', id: config.path },
      location: { path: config.path, startLine: lineOf(config, source) },
      message: `${source} ${reason}`,
      value: { source },
      key: [config.path, source],
      fixable: 'agent',
    }),
  ];
}

function reasonOf(include: Include): string | undefined {
  if (typeof include.project === 'string') {
    const ref = typeof include.ref === 'string' ? include.ref : undefined;
    if (ref && commitSha.test(ref)) return undefined;
    return ref
      ? `is included at "${ref}", not a commit SHA`
      : 'is included from its default branch';
  }
  if (typeof include.remote === 'string')
    return include.integrity ? undefined : 'is included without an integrity hash';
  if (typeof include.component !== 'string') return undefined;
  const version = include.component.split('@')[1] ?? '';
  if (commitSha.test(version) || exactVersion.test(version)) return undefined;
  return version ? `is included at "${version}", not an exact version` : 'has no version';
}
