import { objectOf, type FileSystem } from '@tolva/plugin';
import { parse } from 'yaml';

/** Where a repository keeps its own Semgrep rules, by Semgrep's convention. */
export const ruleFilePatterns = ['.semgrep.{yml,yaml}', '.semgrep/**/*.{yml,yaml}'];

/** The repository's Semgrep rule files, in a stable order. */
export async function ruleFiles(fs: FileSystem): Promise<string[]> {
  const found = await Promise.all(ruleFilePatterns.map((pattern) => fs.glob(pattern)));
  return [...new Set(found.flat())].toSorted();
}

/** The ids of the rules the files define; a file that does not parse defines none. */
export async function ruleIds(paths: readonly string[], fs: FileSystem): Promise<string[]> {
  const texts = await Promise.all(paths.map((path) => fs.read(path)));
  return texts.flatMap((text) => idsIn(text ?? ''));
}

/**
 * The rule id of a Semgrep `check_id`: Semgrep prefixes the ids of local rules with the dotted
 * path of their file's directory, which lies in the tool runner's scratch directory, so the id is
 * the longest known one the check id ends with.
 */
export function ruleIdOf(checkId: string, ids: readonly string[]): string {
  const matching = ids.filter((id) => checkId === id || checkId.endsWith(`.${id}`));
  return matching.toSorted((a, b) => b.length - a.length)[0] ?? checkId;
}

function idsIn(text: string): string[] {
  try {
    const rules = objectOf(parse(text)).rules;
    return (Array.isArray(rules) ? rules : [])
      .map((rule) => objectOf(rule).id)
      .filter((id): id is string => typeof id === 'string');
  } catch {
    return [];
  }
}
