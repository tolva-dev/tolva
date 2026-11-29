import { outputOf, type Module, type Rule } from '@tolva/core';
import { signalOf } from '../shared/signal.ts';
import { endOfLifeDate } from './eol.ts';
import { runtimeVersions } from './versions.ts';

export const endOfLifeRuntime: Rule = {
  id: 'runtime/end-of-life',
  summary: 'Node.js, Ruby, and Python versions past their end of life',
  aspect: 'security',
  severity: 'medium',
  uses: [runtimeVersions.id],
  brief:
    'Move these pins to a supported release line: update version files, CI setup, and container images together, keep a test matrix covering the supported versions, and fix code the upgrade breaks.',
  detect: (input) => {
    const today = new Date().toISOString().slice(0, 10);
    return outputOf(input, runtimeVersions).flatMap((pin) => {
      const ended = endOfLifeDate(pin.runtime, pin.version);
      if (!ended || ended > today) return [];
      return [
        signalOf(endOfLifeRuntime, 'runtime', {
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

export const runtime: Module = {
  id: 'runtime',
  summary: 'Language runtimes past their end of life in version files, CI, and container images',
  appliesTo: () => true,
  providers: [runtimeVersions],
  rules: [endOfLifeRuntime],
};
