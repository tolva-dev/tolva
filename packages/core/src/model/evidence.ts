import type { FileSystem } from '../contracts/filesystem.ts';
import type { IsTestFile } from './test-files.ts';

export interface FeatureEvidence {
  feature: string;
  path: string;
  line: number;
}

const annotation = /@feature\s+([a-z0-9][a-z0-9-]*)/g;

export function findEvidence(
  files: ReadonlyMap<string, string>,
  isTest: IsTestFile,
): FeatureEvidence[] {
  return [...files.entries()]
    .filter(([path]) => isTest(path))
    .flatMap(([path, text]) =>
      text.split('\n').flatMap((line, index) =>
        [...line.matchAll(annotation)].map((match) => ({
          feature: match[1] ?? '',
          path,
          line: index + 1,
        })),
      ),
    );
}

export function evidenceByFeature(evidence: FeatureEvidence[]): Map<string, FeatureEvidence[]> {
  return evidence.reduce(
    (map, item) => map.set(item.feature, [...(map.get(item.feature) ?? []), item]),
    new Map<string, FeatureEvidence[]>(),
  );
}

export async function readEvidence(fs: FileSystem, isTest: IsTestFile): Promise<FeatureEvidence[]> {
  const paths = (await fs.glob('**/*')).filter(isTest);
  const texts = await Promise.all(paths.map((path) => fs.read(path)));
  return findEvidence(new Map(paths.map((path, index) => [path, texts[index] ?? ''])), isTest);
}
