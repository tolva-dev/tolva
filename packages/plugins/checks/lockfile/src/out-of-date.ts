import { outputOf, signalOf, type Rule } from '@tolva/core';
import { rootSync } from './commands.ts';
import { lockfiles } from './lockfiles.ts';
import { syncOf } from './missing.ts';

export const outOfDate: Rule = {
  id: 'lockfile/out-of-date',
  summary: 'Lockfiles that do not lock every dependency the manifests declare',
  aspect: 'reliability',
  severity: 'medium',
  uses: [lockfiles.id],
  detect: (input) =>
    outputOf(input, lockfiles).flatMap(({ path, packageManager, unlocked = [] }) =>
      unlocked.length === 0
        ? []
        : [
            signalOf(outOfDate, 'lockfile', {
              target: { kind: 'file', id: path },
              location: { path, startLine: 1 },
              message: `${path} does not lock ${unlocked.join(', ')}, which the manifests declare`,
              value: { packageManager, unlocked },
              key: [path, ...unlocked],
              fixable: rootSync(input.ecosystems ?? [], packageManager, path)
                ? 'deterministic'
                : 'none',
            }),
          ],
    ),
  fix: async (signal, { ecosystems = [] }) =>
    syncOf(ecosystems, signal.value.packageManager, signal.location?.path),
};
