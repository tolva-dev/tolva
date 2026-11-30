import type { Provider, Rule } from './contract.ts';

/**
 * Rules one language adds to a check module, joined to the module with this id when the plugins
 * are registered; signals keep the module's id, so the rules read like the module's own.
 */
export interface ModuleRules {
  /** The id of the module the rules join, as `manifest`. */
  module: string;
  /** Providers the rules read beyond the module's own. */
  providers?: Provider[];
  rules: Rule[];
}

/** How one typed language escapes its type checker, for the `types/escapes` rule. */
export interface TypeEscapeSpec {
  /** The language fact the module applies to, as `typescript`. */
  language: string;
  /** Extensions of the files it reads, without the dot. */
  extensions: string[];
  /** Escapes in code, matched outside comments and strings, as `: any`. */
  code: RegExp;
  /** Escapes written as comments, as `@ts-ignore`. */
  directive: RegExp;
  /** The line comment marker, as `//`. */
  comment: string;
}
