import type { Aspect } from './aspect.ts';
import type { RepoFacts } from './facts.ts';
import type { FileSystem } from './filesystem.ts';
import type { Signal } from './signal.ts';

export interface Module {
  id: string;
  summary: string;
  appliesTo(facts: RepoFacts): boolean;
  providers: Provider[];
  rules: Rule[];
}

export interface Provider<Output = unknown> {
  id: string;
  run(context: ProviderContext): Promise<Output>;
}

export interface ProviderContext {
  fs: FileSystem;
  facts: RepoFacts;
}

export interface Rule {
  id: string;
  summary: string;
  aspect: Aspect;
  severity: Signal['severity'];
  uses: string[];
  detect(input: RuleInput): Signal[];
}

export interface RuleInput {
  outputs: ReadonlyMap<string, unknown>;
  facts: RepoFacts;
  config: unknown;
}

export function outputOf<Output>(input: RuleInput, provider: Provider<Output>): Output {
  if (!input.outputs.has(provider.id)) throw new Error(`provider ${provider.id} has not run`);
  return input.outputs.get(provider.id) as Output;
}
