import { parse } from 'yaml';
import {
  casesPath,
  claimCasesSchema,
  readFeatures,
  type ClaimCase,
  type Feature,
  type FileSystem,
} from '@tolva/core';

export interface PlannedCase {
  feature: string;
  status: 'goal' | 'invariant';
  path: string;
  case: ClaimCase;
}

export interface PlannedCases {
  cases: PlannedCase[];
  notes: string[];
}

type CheckedFeature = Feature & { status: PlannedCase['status'] };

/** The claim cases of every `goal` and `invariant` feature in `fs`, with what could not be used. */
export async function readClaimCases(fs: FileSystem): Promise<PlannedCases> {
  const features = (await readFeatures(fs)).filter(isChecked);
  const read = await Promise.all(features.map((feature) => casesOf(fs, feature)));
  return { cases: read.flatMap((r) => r.cases), notes: read.flatMap((r) => r.notes) };
}

function isChecked(feature: Feature): feature is CheckedFeature {
  return feature.status === 'goal' || feature.status === 'invariant';
}

async function casesOf(fs: FileSystem, feature: CheckedFeature): Promise<PlannedCases> {
  const path = casesPath(feature.path);
  const text = await fs.read(path);
  if (text === undefined) return { cases: [], notes: [] };
  const parsed = parseCases(text);
  if (!parsed) return { cases: [], notes: [`\`${path}\` is not a list of claim cases`] };
  const known = parsed.filter((c) => feature.claims.includes(c.claim));
  const unknown = parsed
    .filter((c) => !feature.claims.includes(c.claim))
    .map((c) => `\`${path}\` names no claim of \`${feature.id}\`: "${c.claim}"`);
  const cases = known.map((c) => ({ feature: feature.id, status: feature.status, path, case: c }));
  return { cases, notes: unknown };
}

function parseCases(text: string): ClaimCase[] | undefined {
  try {
    const result = claimCasesSchema.safeParse(parse(text));
    return result.success ? result.data : undefined;
  } catch {
    return undefined;
  }
}
