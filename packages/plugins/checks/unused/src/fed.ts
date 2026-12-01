import {
  outputIfRan,
  type Ecosystem,
  type Provider,
  type RuleInput,
  type UnusedItem,
  type UnusedKind,
} from '@tolva/plugin';

/**
 * What the providers the ecosystems feed this rule with found, of these kinds; each provider is read
 * once, in load order.
 */
export function fedItems(input: RuleInput, rule: string, kinds: UnusedKind[]): UnusedItem[] {
  return fedProviders(input.ecosystems, rule)
    .flatMap((provider) => (outputIfRan(input, provider) as UnusedItem[] | undefined) ?? [])
    .filter((item) => kinds.includes(item.kind));
}

/** The providers the ecosystems feed the module with, or one of its rules, each once in load order. */
export function fedProviders(ecosystems: readonly Ecosystem[], rule?: string): Provider[] {
  const providers = ecosystems
    .flatMap((ecosystem) => ecosystem.moduleRules ?? [])
    .filter((addition) => addition.module === 'unused')
    .filter((addition) => rule === undefined || addition.feeds?.includes(rule))
    .flatMap((addition) => addition.providers ?? []);
  return [...new Map(providers.map((provider) => [provider.id, provider])).values()];
}
