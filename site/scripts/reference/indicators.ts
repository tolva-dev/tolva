import {
  aspects,
  countTolerance,
  type Aspect,
  type Module,
  type ModuleRequirements,
  type Provider,
  type Rule,
} from '@tolva/core';
import { builtinModules } from '../../../packages/cli/src/runtime/builtins/index.ts';
import { code, orDash, table, type Page } from './markdown.ts';

const weights = ['critical', 'high', 'normal', 'low'] as const;

export function indicatorsPage(): Page {
  return {
    file: 'indicators.md',
    title: 'Indicators',
    description: 'Every indicator the built-in modules measure, grouped by quality aspect.',
    order: 5,
    body: [...intro(), '', ...indicatorSections(builtinModules)],
  };
}

export function indicatorSections(modules: readonly Module[]): string[] {
  const rows = [...modules]
    .sort((a, b) => a.id.localeCompare(b.id))
    .flatMap((module) =>
      module.rules.map((rule) => ({ aspect: rule.aspect, cells: cells(module, rule) })),
    );
  return aspects.flatMap((aspect) => aspectSection(aspect, rows));
}

export function needsOf(module: Module, rule: Rule): string {
  const used = module.providers.filter((provider) => rule.uses.includes(provider.id));
  const own = requirementsOf(module.requires);
  const alternatives = used.map(providerNeeds).filter((needs) => needs.length > 0);
  return orDash(
    [...own, ...(alternatives.length > 0 ? [alternatives.join(' or ')] : [])].join(', '),
  );
}

function intro(): string[] {
  const tolerances = weights.map((weight) => `${weight} ${countTolerance(weight) ?? 'none'}`);
  return [
    'Every rule of a module is an indicator. Most are *signal counts*: the value is the number of signals the rule found, and lower is better. A rule with a *value metric* reports a measured value instead, in its own unit and direction. The value of every indicator is recorded per default-branch commit in `indicators.jsonl` on the `tolva/history` branch, which drawdown and trend are computed from.',
    '',
    `The tolerance, the drawdown allowed from the best recorded value, comes from the weight of the indicator's aspect in the purpose: ${tolerances.join(', ')}. It applies in the indicator's unit.`,
    '',
    'A count that compares against a limit counts what exceeds it, such as functions over the complexity budget; *Threshold* names the module option (`modules.<module>.<key>` in `.tolva/config.yml`) and its default. *Needs* lists the CI artifacts and tools the indicator is measured from; a rule that reads several providers runs with any of them. An indicator has no value where its module does not apply or what it needs is missing.',
  ];
}

function aspectSection(aspect: Aspect, rows: { aspect: Aspect; cells: string[] }[]): string[] {
  const inAspect = rows.filter((row) => row.aspect === aspect).map((row) => row.cells);
  const header = ['Indicator', 'Kind', 'Unit', 'Direction', 'Module', 'Needs', 'Threshold'];
  const body = inAspect.length > 0 ? table(header, inAspect) : 'No built-in indicators.';
  return [`## ${aspect}`, '', body, ''];
}

function cells(module: Module, rule: Rule): string[] {
  return [
    code(rule.id),
    rule.metric ? 'value metric' : 'signal count',
    rule.metric?.unit ?? 'signals',
    rule.metric?.direction ?? 'down',
    module.id,
    needsOf(module, rule),
    thresholdsOf(module, rule),
  ];
}

function providerNeeds(provider: Provider): string {
  return requirementsOf(provider.requires).join(', ');
}

function requirementsOf(requires: ModuleRequirements | undefined): string[] {
  const artifacts = (requires?.artifacts ?? []).map(code);
  const tools = (requires?.tools ?? []).map((tool) => `${tool.name} ${tool.version}`);
  const optIn = requires?.optIn ? [`${code(`${requires.optIn}: true`)}`] : [];
  return [...artifacts, ...tools, ...optIn];
}

function thresholdsOf(module: Module, rule: Rule): string {
  const keys = (rule.thresholds ?? []).map(
    (threshold) =>
      `${code(`modules.${module.id}.${threshold.key}`)} (default ${threshold.default})`,
  );
  return orDash(keys.join(', '));
}
