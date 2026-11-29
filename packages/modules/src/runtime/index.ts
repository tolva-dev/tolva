import { outputOf, signalOf, type Module, type Rule } from '@tolva/core';
import { runtimeSpecs, type RuntimeSpec } from './specs.ts';
import { runtimeVersions } from './versions.ts';

export type { RuntimeSpec } from './specs.ts';

/** The runtime module over the built-in runtimes plus any a plugin adds. */
export function runtimeModule(extra: RuntimeSpec[] = []): Module {
  const specs = [...runtimeSpecs, ...extra];
  const provider = runtimeVersions(specs);
  const rule: Rule = {
    id: 'runtime/end-of-life',
    summary: `Runtimes past their end of life (${specs.map((spec) => spec.id).join(', ')})`,
    aspect: 'security',
    severity: 'medium',
    uses: [provider.id],
    edits: ['**/*', '.github/workflows/*', '.circleci/config.yml'],
    brief:
      'Move these pins to a supported release line: update version files, CI setup, and container images together, keep a test matrix covering the supported versions, and fix code the upgrade breaks.',
    detect: (input) => {
      const today = new Date().toISOString().slice(0, 10);
      return outputOf(input, provider).flatMap((pin) => {
        const spec = specs.find((each) => each.id === pin.runtime);
        const line = spec?.lineOf(pin.version);
        const ended = line === undefined ? undefined : spec?.endOfLife[line];
        if (!ended || ended > today) return [];
        return [
          signalOf(rule, 'runtime', {
            target: { kind: 'runtime', id: `${pin.runtime}@${pin.version}` },
            location: { path: pin.path, startLine: pin.line },
            message: `${pin.runtime} ${pin.version} reached its end of life on ${ended}`,
            value: { runtime: pin.runtime, version: pin.version, endOfLife: ended },
            key: [pin.path, pin.runtime, pin.version],
            fixable: 'agent',
          }),
        ];
      });
    },
  };
  return {
    id: 'runtime',
    summary: 'Language runtimes past their end of life in version files, CI, and container images',
    appliesTo: () => true,
    providers: [provider],
    rules: [rule],
  };
}

export const runtime = runtimeModule();
