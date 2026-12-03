import type { Module, Rule } from '../contracts/module.ts';
import type { Ecosystem, ModuleRules } from '../contracts/plugin.ts';

/** Each module with the rules and providers the ecosystems add under its id, in load order. */
export function withModuleRules(
  modules: readonly Module[],
  ecosystems: readonly Pick<Ecosystem, 'moduleRules'>[],
): Module[] {
  const additions = ecosystems.flatMap((ecosystem) => ecosystem.moduleRules ?? []);
  return modules.map((module) =>
    additions.filter((addition) => addition.module === module.id).reduce(joined, module),
  );
}

/**
 * Joins one addition; rules, providers, and ignore files the module already has are kept once, and
 * the rules it feeds read its new providers too.
 */
function joined(module: Module, addition: ModuleRules): Module {
  const rules = missing(module.rules, addition.rules);
  const providers = missing(module.providers, addition.providers ?? []);
  const ignoreFiles = (addition.ignoreFiles ?? []).filter(
    (file) => !module.ignoreFiles?.includes(file),
  );
  if (rules.length === 0 && providers.length === 0 && ignoreFiles.length === 0) return module;
  return {
    ...module,
    providers: [...module.providers, ...providers],
    rules: [...module.rules.map((rule) => fed(rule, addition)), ...rules],
    ...(ignoreFiles.length > 0 && { ignoreFiles: [...(module.ignoreFiles ?? []), ...ignoreFiles] }),
  };
}

function fed(rule: Rule, addition: ModuleRules): Rule {
  if (!addition.feeds?.includes(rule.id)) return rule;
  const ids = (addition.providers ?? []).map((provider) => provider.id);
  return { ...rule, uses: [...new Set([...rule.uses, ...ids])] };
}

function missing<Entry extends { id: string }>(present: Entry[], added: Entry[]): Entry[] {
  return added.filter((entry) => !present.some((each) => each.id === entry.id));
}
