import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { builtinPlugins } from '../packages/cli/src/runtime/builtins/index.ts';
import { toolPins } from './tool-pins.ts';

const script = readFileSync(new URL('ci-tools.sh', import.meta.url), 'utf8');
const installed = [...script.matchAll(/^install_tool (\S+) (\S+) /gm)].map(
  ([, name = '', version = '']) => ({
    name,
    version,
  }),
);
const pins = new Map(toolPins(builtinPlugins()).map((pin) => [pin.name, pin.version]));

describe('CI tools', () => {
  it('installs the release binaries tolva itself needs', () => {
    expect(installed.map((tool) => tool.name)).toEqual(
      expect.arrayContaining(['gitleaks', 'actionlint', 'osv-scanner', 'shellcheck']),
    );
  });

  it.each(installed.filter((tool) => pins.has(tool.name)).map((tool) => [tool.name, tool]))(
    '%s is installed at the version its plugin pins',
    (name, tool) => {
      expect(tool.version).toBe(pins.get(name)?.replace(/^v/, ''));
    },
  );
});
