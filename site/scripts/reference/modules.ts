import type { Module, Rule } from '@tolva/core';
import { builtinModules } from '../../../packages/cli/src/runtime/builtins/index.ts';
import { code, sentence, table, type Page } from './markdown.ts';

export function modulesPage(): Page {
  const modules = [...builtinModules].sort((a, b) => a.id.localeCompare(b.id));
  return {
    file: 'modules.md',
    title: 'Modules and rules',
    description: 'The built-in check modules and the rules each one runs.',
    order: 4,
    body: [
      'A module measures one concern; its rules turn what it measured into signals. *Fixable* says how a signal is repaired: `deterministic` by the rule itself, `agent` by a coding agent following the rule brief, or not at all.',
      '',
      ...modules.flatMap(moduleSection),
    ],
  };
}

function moduleSection(module: Module): string[] {
  const rules = [...module.rules].sort((a, b) => a.id.localeCompare(b.id));
  const rows = rules.map((rule) => [
    code(rule.id),
    sentence(rule.summary),
    rule.aspect,
    rule.severity,
    fixable(rule),
  ]);
  const header = ['Rule', 'Summary', 'Aspect', 'Severity', 'Fixable'];
  return [
    `## ${module.id}`,
    '',
    sentence(module.summary),
    '',
    ...(rows.length > 0 ? [table(header, rows), ''] : []),
  ];
}

function fixable(rule: Rule): string {
  if (rule.fix) return 'deterministic';
  return rule.brief ? 'agent' : '—';
}
