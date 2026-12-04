import { type LicenseListing, type WorkflowRecipe } from '@tolva/core';
import { appToken, appTokenStep, notCancelled } from './app-token.ts';

export type Pin = (action: string) => string;

/** The recipe's tests, an SBOM, and `tolva measure`, which uploads the bundle. */
export function measureJob(pin: Pin, action: string, recipe?: WorkflowRecipe): string[] {
  return [
    '  measure:',
    '    runs-on: ubuntu-latest',
    '    timeout-minutes: 30',
    '    permissions:',
    '      contents: read',
    '    steps:',
    ...checkout(pin, ['          persist-credentials: false']),
    ...(recipe ? [...recipe.steps, ...sbom(pin, recipe.licenses)] : []),
    `      - uses: ${action}`,
    ...measureInputs(recipe),
  ];
}

/** Judges the pull request head from the bundle and posts the tolva/verify status and report. */
export function verifyJob(pin: Pin, action: string, appPin?: Pin): string[] {
  return [
    '  verify:',
    "    if: ${{ !cancelled() && github.event_name == 'pull_request' }}",
    '    needs: measure',
    '    runs-on: ubuntu-latest',
    '    timeout-minutes: 15',
    '    permissions:',
    '      contents: read',
    '      statuses: write # post the tolva/verify status',
    '      pull-requests: write # post the report comment',
    "      actions: read # read the bundle the base's CI run uploaded",
    '    steps:',
    ...checkout(pin),
    ...(appPin ? appTokenStep(appPin, false) : []),
    `      - uses: ${action}`,
    ...(appPin
      ? ['        with:', `          token: \${{ steps.${appToken.step}.outputs.token }}`]
      : []),
  ];
}

/** Records the default branch head in tolva/history from the bundle, one run at a time. */
export function recordJob(pin: Pin, action: string): string[] {
  return [
    '  record:',
    "    if: ${{ !cancelled() && github.event_name == 'push' }}",
    '    needs: measure',
    '    runs-on: ubuntu-latest',
    '    timeout-minutes: 20',
    '    concurrency:',
    '      group: tolva-history',
    '      cancel-in-progress: false',
    '    permissions:',
    '      contents: write # push the tolva/history branch',
    '      pull-requests: read # record how closed pull requests ended',
    '    steps:',
    ...checkout(pin),
    `      - uses: ${action}`,
  ];
}

function checkout(pin: Pin, extra: string[] = []): string[] {
  return [
    `      - uses: ${pin('actions/checkout')}`,
    '        with:',
    '          fetch-depth: 0',
    ...extra,
  ];
}

const sbomPath = 'reports/sbom.cdx.json';

/** The ecosystem's license listing when it has one; else syft's SBOM of the installed packages. */
function sbom(pin: Pin, licenses?: LicenseListing): string[] {
  if (licenses) return licenses.steps;
  return [
    '      - name: SBOM from the installed packages',
    `        uses: ${pin('anchore/sbom-action')}`,
    '        with:',
    '          format: cyclonedx-json',
    `          output-file: ${sbomPath}`,
    '          upload-artifact: false',
  ];
}

function measureInputs(recipe?: WorkflowRecipe): string[] {
  if (!recipe) return [];
  const inputs = [
    recipe.reports.lcov && `          lcov: ${recipe.reports.lcov}`,
    recipe.reports.junit && `          junit: ${recipe.reports.junit}`,
    `          sbom: ${recipe.licenses?.path ?? sbomPath}`,
  ].filter((line): line is string => Boolean(line));
  return [notCancelled, '        with:', ...inputs];
}
