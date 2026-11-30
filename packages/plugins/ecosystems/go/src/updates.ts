import { pairedUpdates, type DependencyUpdateReader } from '@tolva/plugin';
import { proxyUpstream } from './proxy.ts';

const requirement =
  /^(?:require\s+)?([A-Za-z0-9][\w.~-]*(?:\/[\w.~-]+)+)\s+(v\d\S*)(?:\s+\/\/.*)?$/;

/** Go modules required in go.mod, diffed from the module proxy's zips. */
export const goModUpdates: DependencyUpdateReader = {
  ecosystem: 'gomod',
  name: 'Go modules',
  read: (file) =>
    /(^|\/)go\.mod$/.test(file.path) ? pairedUpdates(file, requirement, 'gomod') : [],
  references: (path) => [`"${path}"`, `"${path}/`],
  ignore: ['**/go.mod', '**/go.sum', '**/go.work', '**/go.work.sum'],
  upstream: proxyUpstream,
};
