import { outputOf, type DeclaredPackages, type Rule, type RuleInput } from '@tolva/core';
import { lockfiles, type Lockfile } from './lockfiles.ts';

export const directCount = countRule({
  id: 'deps/direct',
  summary:
    'Packages the manifests declare directly, by name per lockfile that records them (raw value)',
  of: (_, declared) => new Set(declared.direct.map((each) => each.name)).size,
});

export const transitiveCount = countRule({
  id: 'deps/transitive',
  summary:
    'Locked packages, by name and version, that no manifest declares directly and the repository does not own (raw value)',
  of: (lockfile, declared) => {
    const direct = new Set(declared.direct.map(key));
    const own = new Set(declared.workspace);
    const rest = lockfile.packages.filter((each) => !direct.has(key(each)) && !own.has(each.name));
    return new Set(rest.map(key)).size;
  },
});

interface CountSpec {
  id: string;
  summary: string;
  of(lockfile: Lockfile, declared: DeclaredPackages): number;
}

/** A package count over the lockfiles that record what is declared; none without one. */
function countRule({ id, summary, of }: CountSpec): Rule {
  const value = (input: RuleInput) => {
    const counted = outputOf(input, lockfiles).flatMap((each) =>
      each.declared ? [of(each, each.declared)] : [],
    );
    return counted.length === 0 ? undefined : counted.reduce((sum, count) => sum + count, 0);
  };
  return {
    id,
    summary,
    aspect: 'maintainability',
    severity: 'low',
    uses: [lockfiles.id],
    detect: () => [],
    metric: { direction: 'down', unit: 'packages', value, informational: true },
  };
}

function key({ name, version }: { name: string; version: string }): string {
  return `${name}@${version}`;
}
