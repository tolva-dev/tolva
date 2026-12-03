import {
  codeMetrics,
  measuredProductFiles,
  signalOf,
  type Aspect,
  type Rule,
  type Severity,
  type SmellKind,
} from '@tolva/plugin';
import { defaultOf, limitOf, type Limit } from './options.ts';
import { byFunction, functionOf, smellsOf, type PlacedSmell } from './smells.ts';

export const swallowedException = functionSmellRule({
  id: 'smells/swallowed-exception',
  summary: 'Functions with an empty exception handler, without even a comment, in non-test sources',
  kind: 'empty-catch',
  aspect: 'reliability',
  severity: 'low',
  describe: (smells) => `${plural(smells.length, 'empty exception handler')}`,
  brief:
    'Handle the exception this empty handler swallows: rethrow it, log it, or recover explicitly. If ignoring it is intended, narrow the caught type and say why in a comment. Keep the behavior of the success path unchanged.',
});

export const evalCall = functionSmellRule({
  id: 'security/eval-call',
  summary:
    'Functions that run code or a shell command built at run time (`eval`, `new Function`, `exec` with a shell) in non-test sources',
  kind: 'dynamic-eval',
  aspect: 'security',
  severity: 'medium',
  describe: (smells) =>
    `runs dynamic code with ${unique(smells.map((smell) => smell.name ?? '?')).join(', ')}`,
  brief:
    'Replace the dynamic code or shell command with a direct call: parse data instead of evaluating it, and pass command arguments as a list without a shell. Keep the behavior unchanged.',
});

export const flagArguments = functionSmellRule({
  id: 'smells/flag-arguments',
  summary:
    'Functions with more positional boolean parameters than the budget (modules.smells.maxFlagParams, default 2) in non-test sources',
  kind: 'flag-param',
  aspect: 'maintainability',
  severity: 'low',
  limit: 'maxFlagParams',
  describe: (smells, max) =>
    `${plural(smells.length, 'boolean flag parameter')} (${smells.map((smell) => smell.name).join(', ')}), over the budget of ${max}`,
  brief:
    'Replace the boolean flag parameters of this function with an options object, an enum, or separate well-named functions, and update its callers. Keep the behavior unchanged.',
});

interface FunctionSmellSpec {
  id: string;
  summary: string;
  kind: SmellKind;
  aspect: Aspect;
  severity: Severity;
  /** The module option over which a function is reported; any smell reports it without one. */
  limit?: Limit;
  describe(smells: PlacedSmell[], max: number): string;
  brief: string;
}

/** A rule with one signal per function whose smells of `kind` exceed its limit, keyed by path and function. */
function functionSmellRule({ kind, limit, describe, ...spec }: FunctionSmellSpec): Rule {
  const rule: Rule = {
    ...spec,
    uses: [codeMetrics.id],
    ...(limit && { thresholds: [{ key: limit, default: defaultOf(limit) }] }),
    detect: (input) => {
      const max = limit ? limitOf(input.config, limit) : 0;
      const smells = smellsOf(measuredProductFiles(input) ?? [], kind);
      return [...byFunction(smells).values()]
        .filter((group) => group.length > max)
        .map((group) => functionSignal(rule, group, describe(group, max)));
    },
  };
  return rule;
}

function functionSignal(rule: Rule, smells: PlacedSmell[], message: string) {
  const [first] = smells as [PlacedSmell, ...PlacedSmell[]];
  const name = functionOf(first);
  return signalOf(rule, 'smells', {
    target: { kind: 'function', id: `${first.path}#${name}` },
    location: { path: first.path, startLine: Math.min(...smells.map((smell) => smell.line)) },
    message: `${name}: ${message}`,
    value: { function: name, count: smells.length, lines: smells.map((smell) => smell.line) },
    key: [first.path, name],
    fixable: 'agent',
  });
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}
