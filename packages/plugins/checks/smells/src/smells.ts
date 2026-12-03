import {
  rawValueRule,
  type Aspect,
  type MeasuredFile,
  type MeasuredSmell,
  type SmellKind,
} from '@tolva/plugin';

/** A smell with the path of its file. */
export interface PlacedSmell extends MeasuredSmell {
  path: string;
}

const topLevel = '(top level)';

/** The smells of one kind in `files`. */
export function smellsOf(files: MeasuredFile[], kind: SmellKind): PlacedSmell[] {
  return files.flatMap((file) =>
    (file.smells ?? [])
      .filter((smell) => smell.kind === kind)
      .map((smell) => ({ ...smell, path: file.path })),
  );
}

/** Smells grouped by their function, keyed `path#function`, in the order they come. */
export function byFunction(smells: PlacedSmell[]): Map<string, PlacedSmell[]> {
  return smells.reduce((groups, smell) => {
    const key = functionKey(smell);
    groups.set(key, [...(groups.get(key) ?? []), smell]);
    return groups;
  }, new Map<string, PlacedSmell[]>());
}

export function functionOf(smell: MeasuredSmell): string {
  return smell.function ?? topLevel;
}

function functionKey(smell: PlacedSmell): string {
  return `${smell.path}#${functionOf(smell)}`;
}

interface SmellCountSpec {
  id: string;
  summary: string;
  kind: SmellKind;
  unit: string;
  aspect?: Aspect;
}

/**
 * An informational count of one smell in non-test, non-generated files, broken down by function.
 * A maintainability smell is size-like, judged per line of feature work; a reliability or security
 * smell is a risk wherever it lands, so it stays absolute.
 */
export function smellCount({ kind, ...spec }: SmellCountSpec) {
  return rawValueRule({
    ...spec,
    ...(spec.aspect === undefined && { kind: 'size' as const }),
    of: (files) => smellsOf(files, kind).length,
    parts: (files) =>
      Object.fromEntries(
        [...byFunction(smellsOf(files, kind))].map(([key, smells]) => [key, smells.length]),
      ),
  });
}
