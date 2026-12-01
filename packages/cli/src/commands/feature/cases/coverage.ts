import {
  casesPath,
  claimCasesSchema,
  readFeatures,
  type ClaimCase,
  type Feature,
  type FileSystem,
} from '@tolva/core';
import { parse, stringify } from 'yaml';

/** A feature with only the claims no case covers yet, and its cases file when it has one. */
export interface UncoveredFeature {
  feature: Feature;
  existing?: string;
}

/**
 * `goal` and `invariant` features with claims no case names, such as the acceptance claims a Build
 * spec added: a claim with a case is never drafted again. A cases file that is not a valid list is
 * left to its owner.
 */
export async function uncoveredFeatures(fs: FileSystem): Promise<UncoveredFeature[]> {
  const features = (await readFeatures(fs)).filter(needsCases);
  const texts = await Promise.all(features.map(async (f) => fs.read(casesPath(f.path))));
  return features.flatMap((feature, index) => uncovered(feature, texts[index]));
}

/** The cases file with the new cases: appended to the owner's text, or a new file with a header. */
export function casesContent(existing: string | undefined, cases: readonly ClaimCase[]): string {
  if (existing === undefined) return header + stringify(cases);
  const appended = `${existing.replace(/\n*$/, '\n')}${stringify(cases)}`;
  const before = casesOf(existing)?.length ?? 0;
  return casesOf(appended)?.length === before + cases.length
    ? appended
    : header + stringify([...(casesOf(existing) ?? []), ...cases]);
}

function needsCases(feature: Feature): boolean {
  const checked = feature.status === 'goal' || feature.status === 'invariant';
  return checked && feature.claims.length > 0 && feature.issues.length === 0;
}

function uncovered(feature: Feature, text: string | undefined): UncoveredFeature[] {
  if (text === undefined) return [{ feature }];
  const cases = casesOf(text);
  if (!cases) return [];
  const covered = new Set(cases.map((each) => each.claim));
  const claims = feature.claims.filter((claim) => !covered.has(claim));
  return claims.length > 0 ? [{ feature: { ...feature, claims }, existing: text }] : [];
}

function casesOf(text: string): ClaimCase[] | undefined {
  try {
    const parsed = claimCasesSchema.safeParse(parse(text) ?? []);
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

const header = [
  '# Drafted by tolva from the claims in the feature file. Read every command before merging:',
  '# once on the default branch, stage:verify runs them against each pull request head.',
  '',
].join('\n');
