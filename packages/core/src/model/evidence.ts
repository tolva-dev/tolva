import type { FileSystem } from '../contracts/filesystem.ts';

export interface FeatureEvidence {
  feature: string;
  path: string;
  line: number;
}

const annotation = /@feature\s+([a-z0-9][a-z0-9-]*)/g;
export const testFilePattern =
  /(^|\/)(tests?|spec|__tests__)\/|[._-](test|spec)\.[a-z]+$|_test\.go$|Test\.(kt|java)$/;

export function findEvidence(files: ReadonlyMap<string, string>): FeatureEvidence[] {
  return [...files.entries()]
    .filter(([path]) => testFilePattern.test(path))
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

export async function readEvidence(fs: FileSystem): Promise<FeatureEvidence[]> {
  const paths = (await fs.glob('**/*')).filter((path) => testFilePattern.test(path));
  const texts = await Promise.all(paths.map((path) => fs.read(path)));
  return findEvidence(new Map(paths.map((path, index) => [path, texts[index] ?? ''])));
}
