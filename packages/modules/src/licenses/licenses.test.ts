import { runCheck, staticArtifacts } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { noFacts } from '../check.fixtures.ts';
import { memoryFs } from '../fs.fixtures.ts';
import { licenses } from './index.ts';

const component = (name: string, licenses?: object[]) => ({
  name,
  version: '1.0.0',
  purl: `pkg:npm/${name}@1.0.0`,
  ...(licenses && { licenses }),
});
const sbom = (components: object[]) =>
  JSON.stringify({
    bomFormat: 'CycloneDX',
    components: [{ name: './', version: 'UNKNOWN' }, ...components],
  });

async function messages(text: string, config?: object) {
  const report = await runCheck({
    modules: [licenses],
    fs: memoryFs({}),
    facts: noFacts,
    artifacts: staticArtifacts({ 'tolva-sbom': { 'tolva-sbom': text } }),
    ...(config && { config: { licenses: config } }),
  });
  return report.aspects.flatMap((a) =>
    a.indicators.flatMap((i) => i.signals.map((s) => `${s.rule}: ${s.message}`)),
  );
}

describe('licenses module', () => {
  it('reports licenses outside the allow list and unknown ones', async () => {
    const text = sbom([
      component('ok', [{ license: { id: 'MIT' } }]),
      component('dual', [{ expression: '(MIT OR GPL-3.0-only)' }]),
      component('both', [{ expression: 'Apache-2.0 AND LGPL-2.1-only' }]),
      component('gpl', [{ license: { id: 'GPL-3.0-only' } }]),
      component('mystery'),
    ]);
    expect((await messages(text)).toSorted()).toEqual([
      'licenses/not-allowed: both@1.0.0 is Apache-2.0 AND LGPL-2.1-only',
      'licenses/not-allowed: gpl@1.0.0 is GPL-3.0-only',
      'licenses/unknown: mystery@1.0.0 has no known license',
    ]);
    expect(
      await messages(text, { allow: ['MIT', 'GPL-3.0-only', 'Apache-2.0', 'LGPL-2.1-only'] }),
    ).toEqual(['licenses/unknown: mystery@1.0.0 has no known license']);
  });

  it('reports one conformance signal when most of the SBOM has no license data', async () => {
    const mostlyUnknown = sbom([
      component('a', [{ license: { id: 'MIT' } }]),
      component('b'),
      component('c'),
    ]);
    expect(await messages(mostlyUnknown)).toEqual([
      'licenses/unknown: The SBOM has license data for 1 of 3 dependencies; generate it from installed packages',
    ]);
    expect(await messages('not json')).toEqual([]);
  });
});
