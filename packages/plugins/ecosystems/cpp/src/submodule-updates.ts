import type { ChangedLines, DependencyUpdate, DependencyUpdateReader } from '@tolva/plugin';
import { submoduleUpstream } from './submodules.ts';

const gitlink = /^Subproject commit ([0-9a-f]{40})$/;

/** Git submodules moved to another commit, diffed from the GitHub source archives of both commits. */
export const submoduleUpdates: DependencyUpdateReader = {
  ecosystem: 'gitsubmodule',
  name: 'git submodules',
  read: (file) => commitUpdates(file),
  references: (name) => [`${name}/`],
  ignore: ['.gitmodules'],
  upstream: submoduleUpstream,
};

function commitUpdates(file: ChangedLines): DependencyUpdate[] {
  const commit = (lines: string[]) => lines.map((line) => gitlink.exec(line)?.[1]).find(Boolean);
  const [from, to] = [commit(file.removed), commit(file.added)];
  if (!from || !to || from === to) return [];
  return [{ ecosystem: 'gitsubmodule', name: file.path, from, to, path: file.path }];
}
