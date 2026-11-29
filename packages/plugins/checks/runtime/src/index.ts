import {
  outputOf,
  signalOf,
  type Module,
  type Plugin,
  type Rule,
  type RuntimeSpec,
} from '@tolva/core';
import { runtimeSpecsOf, runtimeVersions } from './versions.ts';

const rule: Rule = {
  id: 'runtime/end-of-life',
  summary: 'Runtimes past their end of life',
  aspect: 'security',
  severity: 'medium',
  uses: [runtimeVersions.id],
  brief:
    'Move these pins to a supported release line: update version files, CI setup, and container images together, keep a test matrix covering the supported versions, and fix code the upgrade breaks.',
  detect: (input) => {
    const today = new Date().toISOString().slice(0, 10);
    const specs = runtimeSpecsOf(input.ecosystems);
    return outputOf(input, runtimeVersions).flatMap((pin) => {
      const ended = endOfLife(specs, pin.runtime, pin.version);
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

/** The runtime module over every runtime the registered ecosystems declare. */
export const runtime: Module = {
  id: 'runtime',
  summary: 'Language runtimes past their end of life in version files, CI, and container images',
  appliesTo: () => true,
  providers: [runtimeVersions],
  rules: [rule],
};

function endOfLife(specs: RuntimeSpec[], runtime: string, version: string): string | undefined {
  const spec = specs.find((each) => each.id === runtime);
  const line = spec?.lineOf(version);
  return line === undefined ? undefined : spec?.endOfLife[line];
}

export const plugin: Plugin = { name: '@tolva/plugin-checks-runtime', modules: [runtime] };

export default plugin;
