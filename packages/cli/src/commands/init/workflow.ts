const checkout = 'actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1';
const setupNode = 'actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0';
const cli = 'npx --yes @tolva/cli@0';

export function workflowTemplate(defaultBranch: string): string {
  const setup = [
    `      - uses: ${checkout}`,
    '        with:',
    '          fetch-depth: 0',
    `      - uses: ${setupNode}`,
    '        with:',
    '          node-version: 24',
  ];
  return [
    'name: tolva',
    '',
    'on:',
    '  pull_request:',
    '  push:',
    `    branches: [${defaultBranch}]`,
    '',
    'permissions:',
    '  contents: read',
    '',
    'jobs:',
    '  check:',
    "    if: ${{ github.event_name == 'pull_request' }}",
    '    runs-on: ubuntu-latest',
    '    steps:',
    ...setup,
    `      - run: ${cli} quality:check --diff "origin/$GITHUB_BASE_REF" --fail-on new`,
    '',
    '  record:',
    "    if: ${{ github.event_name == 'push' }}",
    '    runs-on: ubuntu-latest',
    '    permissions:',
    '      contents: write # push the tolva/history branch',
    '    concurrency:',
    '      group: tolva-record',
    '      cancel-in-progress: false',
    '    steps:',
    ...setup,
    `      - run: ${cli} quality:record`,
    '',
  ].join('\n');
}
