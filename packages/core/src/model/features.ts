import type { FileSystem } from '../contracts/filesystem.ts';

export const featureStatuses = ['proposed', 'goal', 'invariant', 'retired'] as const;
export type FeatureStatus = (typeof featureStatuses)[number];

export interface Feature {
  path: string;
  id: string;
  status: FeatureStatus;
  title: string;
  description: string;
  claims: string[];
  issues: string[];
}

export const featureDirectory = '.tolva/features';

export function parseFeature(path: string, text: string): Feature {
  const [, frontmatter = '', body = ''] = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text) ?? [];
  const fields = Object.fromEntries(
    frontmatter
      .split('\n')
      .map((line) => line.split(':').map((part) => part.trim()) as [string, string]),
  );
  const fallbackId = path.split('/').at(-1)?.replace(/\.md$/, '') ?? '';
  const status = fields.status as FeatureStatus;
  const [intro = '', claimsSection = ''] = body.split(/^## Claims\s*$/m);
  const claims = claimsSection
    .split('\n')
    .filter((line) => line.startsWith('- '))
    .map((line) => line.slice(2).trim());
  return {
    path,
    id: fields.id || fallbackId,
    status: featureStatuses.includes(status) ? status : 'proposed',
    title: /^# (.+)$/m.exec(intro)?.[1]?.trim() ?? fallbackId,
    description: intro.replace(/^# .+$/m, '').trim(),
    claims,
    issues: featureIssues(frontmatter, fields, status, claims),
  };
}

function featureIssues(
  frontmatter: string,
  fields: Record<string, string>,
  status: string,
  claims: string[],
) {
  return [
    ...(frontmatter ? [] : ['missing frontmatter']),
    ...(fields.id ? [] : ['missing id']),
    ...(featureStatuses.includes(status as FeatureStatus)
      ? []
      : [`unknown status "${status ?? ''}"`]),
    ...(claims.length > 0 ? [] : ['no claims']),
  ];
}

export async function readFeatures(fs: FileSystem): Promise<Feature[]> {
  const paths = await fs.glob(`${featureDirectory}/*.md`);
  const texts = await Promise.all(paths.map((path) => fs.read(path)));
  return paths.map((path, index) => parseFeature(path, texts[index] ?? ''));
}
