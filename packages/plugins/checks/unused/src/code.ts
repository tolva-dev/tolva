import { isGenerated, signalOf, type Rule, type RuleInput, type UnusedItem } from '@tolva/plugin';
import { fedItems } from './fed.ts';

export const unusedFile: Rule = {
  id: 'unused/file',
  summary: 'Source files that no entry point reaches',
  aspect: 'maintainability',
  severity: 'low',
  uses: [],
  brief:
    'This file is not reached from any entry point. Search the repository for references the analysis cannot see (dynamic imports, globs, scripts, configuration, documentation). If there are none, delete the file; otherwise leave it and explain where it is used.',
  detect: (input) =>
    found(input, unusedFile, ['file']).map((item) =>
      signalOf(unusedFile, 'unused', {
        target: { kind: 'file', id: item.path },
        location: { path: item.path },
        message: `${item.path} is not used`,
        value: {},
        key: [item.path],
        fixable: 'agent',
      }),
    ),
};

export const unusedExport: Rule = {
  id: 'unused/export',
  summary: 'Exports and exported types no other module imports',
  aspect: 'maintainability',
  severity: 'low',
  uses: [],
  brief:
    'This export is not imported anywhere. Check for references the analysis cannot see (dynamic imports, public package API, documentation). If there are none, remove the `export` keyword, and remove the declaration as well when nothing in its own file uses it. Keep behavior unchanged.',
  detect: (input) =>
    found(input, unusedExport, ['export', 'type']).map((item) =>
      signalOf(unusedExport, 'unused', {
        target: { kind: 'export', id: `${item.path}#${item.name}` },
        location: { path: item.path, startLine: item.line },
        message: `${item.kind === 'type' ? 'type ' : ''}${item.name} is exported but not used`,
        value: { name: item.name, kind: item.kind },
        key: [item.path, item.name],
        fixable: 'agent',
      }),
    ),
};

function found(input: RuleInput, rule: Rule, kinds: UnusedItem['kind'][]): UnusedItem[] {
  return fedItems(input, rule.id, kinds).filter(
    (item) => !isGenerated(item.path, input.ecosystems),
  );
}
