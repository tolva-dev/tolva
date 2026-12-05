import { ciScriptItem, ciScripts } from '@tolva/plugin';

export { asRoot } from '@tolva/plugin';

/** A recipe's steps as the `script` and `after_script` of a GitLab job. */
export function scripts(lines: readonly string[]): { script: string[]; after: string[] } {
  return ciScripts(lines, 4);
}

/** One shell command as a list item of `script`, a block when it spans lines. */
export function scriptItem(command: string): string[] {
  return ciScriptItem(command, 4);
}
