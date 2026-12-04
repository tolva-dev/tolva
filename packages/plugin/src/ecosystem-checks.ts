import type { Provider, Rule } from './contract.ts';
import type { IgnoreFile } from './ignore-files.ts';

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
  /** Ids of rules the module already has that read these providers as well, as `unused/file`. */
  feeds?: string[];
  /** Files the added providers' tools read ignores from. */
  ignoreFiles?: IgnoreFile[];
}

export type UnusedKind = 'file' | 'export' | 'type' | 'dependency' | 'devDependency';

/**
 * One thing a provider fed to the `unused` module found unused; `path` is the file, or the
 * manifest that declares a dependency.
 */
export interface UnusedItem {
  kind: UnusedKind;
  path: string;
  name: string;
  line?: number;
}

/** How one language's manifest drops a dependency, for the `unused/dependency` fix. */
export interface ManifestEdit {
  /** The manifest's file name, as `package.json`. */
  file: string;
  /** The text without `name` in `field`, or undefined when it is not listed there. */
  without(text: string, field: string, name: string): string | undefined;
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

/** How comments start in one language's files, for the `notes` module. */
export interface CommentMarkers {
  /** Extensions of the files, without the dot, as `py`. */
  extensions?: string[];
  /** Whole file names, as `Gemfile`. */
  names?: string[];
  /** Markers that start a comment anywhere outside a string, as `#`. */
  inline: string[];
  /** Markers that start a comment only at the start of a line, as `*` inside a block comment. */
  leading?: string[];
}

/**
 * A strict compiler or type checker setting that is off, found by a provider an ecosystem feeds to
 * `types/strict-off` (module rules with `feeds`); read from configuration files, never by building.
 */
export interface StrictSetting {
  /** The configuration file that leaves it off, where turning it on belongs. */
  path: string;
  line?: number;
  /**
   * The setting's name, as `Nullable`, when one file can leave several off; the finding is keyed by
   * the path and the setting. tsconfig's one `strict` switch leaves it out.
   */
  setting?: string;
  /** What is off, as `Nullable is not enabled`. */
  message: string;
}
