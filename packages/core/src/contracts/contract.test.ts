import type { RepoFacts as PluginFacts, Signal as PluginSignal } from '@tolva/plugin';
import { describe, expectTypeOf, it } from 'vitest';
import type { RepoFacts } from '../facts/facts.ts';
import type { Signal } from '../signals/signal.ts';

describe('core contract', () => {
  it("describes exactly the plugin contract's types", () => {
    expectTypeOf<Signal>().toEqualTypeOf<PluginSignal>();
    expectTypeOf<RepoFacts>().toEqualTypeOf<PluginFacts>();
  });
});
