import type { RepoFacts as PluginFacts, Signal as PluginSignal } from '@tolva/plugin';
import type { RepoFacts } from './facts.ts';
import type { Signal } from './signal.ts';

/** Compile-time proof that core's schemas describe exactly the plugin contract's types. */
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;

export const contractMatches: [Same<Signal, PluginSignal>, Same<RepoFacts, PluginFacts>] = [
  true,
  true,
];
