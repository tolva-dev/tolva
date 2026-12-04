import type { CiWorkflow, WorkflowInput } from '@tolva/core';
import { appToken } from './app-token.ts';
import { measureJob, recordJob, verifyJob, type Pin } from './workflow-jobs.ts';

/** Pins tolva's own CI already uses, so most workflows need no lookups. */
const known: Record<string, string> = {
  'actions/checkout': '3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1',
  'actions/setup-node': '949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0',
  'pnpm/action-setup': '73e46992e05b19abd31f2f3c20e0e7370d762115 # v6.1.1',
  'anchore/sbom-action': 'dfcb83b97731532d72be422cbc51ee64adb6fd56 # v0.24.4',
};

/** tolva's composite actions, one per job; init pins them to one release of tolva. */
export const tolvaActions = {
  measure: 'tolva-dev/tolva/actions/measure',
  verify: 'tolva-dev/tolva/actions/verify',
  record: 'tolva-dev/tolva/actions/record',
} as const;

export const workflow: CiWorkflow = {
  path: '.github/workflows/tolva.yml',
  uses: [...Object.values(tolvaActions), 'actions/checkout', 'anchore/sbom-action'],
  pins: known,
  app: { uses: [appToken.action], secrets: appToken.secrets },
  render: workflowTemplate,
};

/**
 * tolva's jobs as an Actions workflow: measure every commit, verify pull requests from the bundle,
 * record the default branch from it. The recipe is used only when all its actions are pinned.
 */
export function workflowTemplate({ defaultBranch, pins, recipe, app }: WorkflowInput): string {
  const pin: Pin = (action) => pins.get(action) ?? '';
  const usable = recipe && recipe.steps.every((line) => !line.trimEnd().endsWith('uses:'));
  const tolva = (action: string) => pins.get(action) ?? `${action}@v0`;
  return [
    'name: tolva',
    '',
    ...header(usable ? recipe.id : undefined),
    ...trigger(defaultBranch),
    'jobs:',
    ...measureJob(pin, tolva(tolvaActions.measure), usable ? recipe : undefined),
    '',
    ...verifyJob(pin, tolva(tolvaActions.verify), app ? pinOr(pins) : undefined),
    '',
    ...recordJob(pin, tolva(tolvaActions.record)),
    '',
  ].join('\n');
}

function header(recipe: string | undefined): string[] {
  const measured = recipe
    ? `# measure runs the tests with JUnit and coverage (${recipe}) and an SBOM, then tolva measure;`
    : '# measure runs tolva measure. To include test results and coverage, add the steps for your\n# ecosystem from https://github.com/tolva-dev/tolva/blob/main/docs/support.md#ci-artifacts;';
  return [
    measured,
    '# verify judges pull requests and record keeps the default branch, both from its bundle.',
    '# If your CI already runs the tests, you can instead add tolva-dev/tolva at the end of that job.',
  ];
}

function trigger(defaultBranch: string): string[] {
  return [
    'on:',
    '  pull_request:',
    '  push:',
    `    branches: [${defaultBranch}] # records the default branch to compare against`,
    '',
    'permissions:',
    '  contents: read',
    '',
  ];
}

/** The pinned reference, or the action's major tag when it could not be pinned. */
function pinOr(pins: ReadonlyMap<string, string>): Pin {
  return (action) => pins.get(action) ?? `${action}@v2`;
}
