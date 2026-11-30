import type { WorkflowSecret } from '@tolva/core';

export const notCancelled = '        if: ${{ !cancelled() }}';

/** Mints an installation token from repository secrets, so the gate posts as the GitHub App. */
export const appToken = {
  action: 'actions/create-github-app-token',
  step: 'app-token',
  secrets: [
    { name: 'TOLVA_APP_ID', value: 'the GitHub App id' },
    { name: 'TOLVA_APP_PRIVATE_KEY', value: 'the contents of the GitHub App private key file' },
  ] satisfies WorkflowSecret[],
};

export function appTokenStep(pin: (action: string) => string, afterTests: boolean): string[] {
  const [id, key] = appToken.secrets.map(({ name }) => `\${{ secrets.${name} }}`);
  return [
    '      - name: Token of the tolva GitHub App',
    `        id: ${appToken.step}`,
    ...(afterTests ? [notCancelled] : []),
    `        uses: ${pin(appToken.action)}`,
    '        with:',
    `          app-id: ${id}`,
    `          private-key: ${key}`,
  ];
}
