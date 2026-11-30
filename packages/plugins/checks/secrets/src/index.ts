import { outputOf, signalOf, type Module, type Plugin, type Rule } from '@tolva/core';
import { committedSecrets } from './committed.ts';
import { gitleaks } from './gitleaks.ts';
import { gitleaksAllowlists, gitleaksIgnoreFile } from './gitleaks-ignores.ts';
import { gitleaksSecret } from './leaks.ts';

export { committedSecrets, type SecretHit } from './committed.ts';
export { gitleaks, gitleaksTool, parseGitleaksJson, type Leak } from './gitleaks.ts';
export { gitleaksSecret } from './leaks.ts';

export const committedSecret: Rule = {
  id: 'secrets/committed',
  summary: 'Credentials committed to the repository, by well-known token formats',
  aspect: 'security',
  severity: 'high',
  uses: [committedSecrets.id],
  detect: (input) =>
    outputOf(input, committedSecrets).map((hit) =>
      signalOf(committedSecret, 'secrets', {
        target: { kind: 'file', id: hit.path },
        location: { path: hit.path, startLine: hit.line },
        message: `Possible ${hit.kind} (${hit.preview}); rotate it, then remove it from the repository`,
        value: { kind: hit.kind },
        key: [hit.path, hit.kind, hit.preview],
        fixable: 'none',
      }),
    ),
};

export const secrets: Module = {
  id: 'secrets',
  summary:
    'Committed credentials: cloud, forge, chat, payment, and AI API keys, private keys, and what gitleaks finds',
  appliesTo: () => true,
  providers: [committedSecrets, gitleaks],
  rules: [committedSecret, gitleaksSecret],
  ignoreFiles: [gitleaksIgnoreFile, gitleaksAllowlists],
};

export const plugin: Plugin = { name: '@tolva/plugin-checks-secrets', modules: [secrets] };

export default plugin;
