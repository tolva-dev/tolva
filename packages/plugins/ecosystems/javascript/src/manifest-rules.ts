import { outputOf, signalOf, type ModuleRules, type Rule } from '@tolva/plugin';
import { missingManifestLicense } from './manifest-license.ts';
import { packageManifests, type PackageManifest } from './manifests.ts';

export const noTestScript: Rule = {
  id: 'manifest/no-test-script',
  summary: 'JavaScript repositories where no package.json has a working test script',
  aspect: 'reliability',
  severity: 'medium',
  uses: [packageManifests.id],
  brief:
    'Add a test script that runs the repository’s tests with the test runner it already uses, or set up the ecosystem’s standard runner with one test for existing behavior, and run it in CI.',
  detect: (input) => {
    const { packages } = outputOf(input, packageManifests);
    if (!packages.some((pkg) => pkg.path === 'package.json') || packages.some(hasTestScript))
      return [];
    const spec = {
      target: { kind: 'file', id: 'package.json' },
      location: { path: 'package.json', startLine: 1 },
      message: 'No test script',
      key: [],
      fixable: 'agent' as const,
    };
    return [signalOf(noTestScript, 'manifest', spec)];
  },
};

/** The `manifest` module's package.json rules: the license field and the test script. */
export const manifestRules: ModuleRules = {
  module: 'manifest',
  providers: [packageManifests],
  rules: [missingManifestLicense, noTestScript],
};

function hasTestScript({ manifest }: PackageManifest): boolean {
  const test = (manifest.scripts as Record<string, unknown> | undefined)?.test;
  return typeof test === 'string' && !test.includes('no test specified');
}
