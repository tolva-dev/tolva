import {
  outputIfRan,
  signalOf,
  type Ecosystem,
  type Provider,
  type Rule,
  type RuleInput,
  type StrictSetting,
} from '@tolva/plugin';

export const strictOff: Rule = {
  id: 'types/strict-off',
  summary: 'Strict compiler and type checker settings left off, read from configuration files',
  aspect: 'maintainability',
  severity: 'medium',
  uses: [],
  brief:
    'Turn on the strict setting this finding names, in the file it names, and fix the errors it reveals without changing behavior. If that is too large, turn it on and add the narrowest per-line suppressions with a TODO.',
  detect: (input) =>
    fedSettings(input).map((setting) =>
      signalOf(strictOff, 'types', {
        target: { kind: 'file', id: setting.path },
        location: { path: setting.path, startLine: setting.line ?? 1 },
        message: setting.message,
        key: setting.setting === undefined ? [setting.path] : [setting.path, setting.setting],
        fixable: 'agent',
      }),
    ),
};

/** The providers the ecosystems feed `types/strict-off` with, each once in load order. */
export function strictProviders(ecosystems: readonly Ecosystem[]): Provider[] {
  const providers = ecosystems
    .flatMap((ecosystem) => ecosystem.moduleRules ?? [])
    .filter((addition) => addition.module === 'types' && addition.feeds?.includes(strictOff.id))
    .flatMap((addition) => addition.providers ?? []);
  return [...new Map(providers.map((provider) => [provider.id, provider])).values()];
}

function fedSettings(input: RuleInput): StrictSetting[] {
  return strictProviders(input.ecosystems).flatMap(
    (provider) => (outputIfRan(input, provider) as StrictSetting[] | undefined) ?? [],
  );
}
