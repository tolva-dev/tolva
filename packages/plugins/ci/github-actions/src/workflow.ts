import {
  reportArtifacts,
  type CiWorkflow,
  type LicenseListing,
  type WorkflowInput,
  type WorkflowRecipe,
} from '@tolva/core';
import { appToken, appTokenStep, notCancelled } from './app-token.ts';

/** Pins tolva's own CI already uses, so most workflows need no lookups. */
const known: Record<string, string> = {
  'actions/checkout': '3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1',
  'actions/setup-node': '949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0',
  'pnpm/action-setup': '73e46992e05b19abd31f2f3c20e0e7370d762115 # v6.1.1',
  'anchore/sbom-action': 'dfcb83b97731532d72be422cbc51ee64adb6fd56 # v0.24.4',
};

export const workflow: CiWorkflow = {
  path: '.github/workflows/tolva.yml',
  uses: ['tolva-dev/tolva', 'actions/checkout', 'anchore/sbom-action'],
  pins: known,
  app: { uses: [appToken.action], secrets: appToken.secrets },
  render: workflowTemplate,
};

/** The tolva gate as an Actions workflow; the recipe is used only when all its actions are pinned. */
export function workflowTemplate({ defaultBranch, pins, recipe, app }: WorkflowInput): string {
  const pin = (action: string) => pins.get(action) ?? '';
  const usable = recipe && recipe.steps.every((line) => !line.trimEnd().endsWith('uses:'));
  const reports = usable ? recipe.reports : undefined;
  return [
    'name: tolva',
    '',
    reports
      ? `# The tolva gate: tests with JUnit and coverage (${recipe?.id}), an SBOM, then tolva's checks.`
      : '# The tolva gate. To include test results and coverage, add the steps for your ecosystem from\n# https://github.com/tolva-dev/tolva/blob/main/docs/plan/modules-and-tools.md#ci-artifacts',
    '# If your CI already runs the tests, you can instead add the tolva step at the end of that job.',
    ...trigger(defaultBranch),
    ...job(pin),
    ...(usable ? recipe.steps : []),
    ...(reports ? sbom(pin, recipe?.licenses) : []),
    ...(app ? appTokenStep(pinOr(pins), Boolean(reports)) : []),
    `      - uses: ${pins.get('tolva-dev/tolva') ?? 'tolva-dev/tolva@v0'}`,
    ...actionInputs(reports, app, recipe?.licenses),
    '',
  ].join('\n');
}

function trigger(defaultBranch: string): string[] {
  return [
    'on:',
    '  pull_request:',
    '  push:',
    `    branches: [${defaultBranch}] # keeps reports of the default branch to compare against`,
    '',
    'permissions:',
    '  contents: read',
    '',
  ];
}

function job(pin: (action: string) => string): string[] {
  return [
    'jobs:',
    '  gate:',
    '    runs-on: ubuntu-latest',
    '    timeout-minutes: 30',
    '    permissions:',
    '      contents: read',
    '      statuses: write # post the tolva/verify status',
    '      pull-requests: write # post the report comment',
    '    steps:',
    `      - uses: ${pin('actions/checkout')}`,
    '        with:',
    '          fetch-depth: 0',
  ];
}

/** The ecosystem's license listing when it has one, which the action keeps as the SBOM; else syft. */
function sbom(pin: (action: string) => string, licenses?: LicenseListing): string[] {
  if (licenses) return licenses.steps;
  return [
    '      - name: SBOM from the installed packages',
    `        uses: ${pin('anchore/sbom-action')}`,
    '        with:',
    '          format: cyclonedx-json',
    `          artifact-name: ${reportArtifacts.sbom}`,
  ];
}

function actionInputs(
  reports: WorkflowRecipe['reports'] | undefined,
  app?: boolean,
  licenses?: LicenseListing,
): string[] {
  const inputs = [
    reports?.lcov && `          lcov: ${reports.lcov}`,
    reports?.junit && `          junit: ${reports.junit}`,
    reports && licenses && `          licenses: ${licenses.path}`,
    app && `          token: \${{ steps.${appToken.step}.outputs.token }}`,
  ].filter((line): line is string => Boolean(line));
  return [
    ...(reports ? [notCancelled] : []),
    ...(inputs.length > 0 ? ['        with:', ...inputs] : []),
  ];
}

/** The pinned reference, or the action's major tag when it could not be pinned. */
function pinOr(pins: ReadonlyMap<string, string>) {
  return (action: string) => pins.get(action) ?? `${action}@v2`;
}
