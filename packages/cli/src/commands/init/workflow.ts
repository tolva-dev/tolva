const checkout = 'actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1';

export function workflowTemplate(): string {
  return [
    'name: tolva',
    '',
    '# The tolva gate. To include test results and coverage, move the tolva step to the end of the job',
    '# that runs the tests and pass the reports, for example `with: { lcov: coverage/lcov.info }`.',
    'on:',
    '  pull_request:',
    '',
    'permissions:',
    '  contents: read',
    '',
    'jobs:',
    '  gate:',
    '    runs-on: ubuntu-latest',
    '    timeout-minutes: 30',
    '    permissions:',
    '      contents: read',
    '      statuses: write # post the tolva/verify status',
    '      pull-requests: write # post the report comment',
    '    steps:',
    `      - uses: ${checkout}`,
    '        with:',
    '          fetch-depth: 0',
    '      - uses: tolva-dev/tolva@v0',
    '',
  ].join('\n');
}
