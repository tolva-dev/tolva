import { featureDirectory, type FeatureStatus } from './features.ts';

/** A feature file as tolva writes it: what `parseFeature` reads back without issues. */
export interface FeatureDraft {
  id: string;
  status: FeatureStatus;
  title: string;
  description: string;
  claims: readonly string[];
}

/** Pure: where the feature with this id lives. */
export function featurePath(id: string): string {
  return `${featureDirectory}/${id}.md`;
}

/** Pure: the text of a new feature file. */
export function renderFeature({ id, status, title, description, claims }: FeatureDraft): string {
  return [
    `---\nid: ${id}\nstatus: ${status}\n---\n# ${title}`,
    ...(description.trim() ? [description.trim()] : []),
    '## Claims',
    `${claims.map((claim) => `- ${claim}`).join('\n')}\n`,
  ].join('\n\n');
}

/** Pure: an existing feature file with its status set and `claims` added after its last claim. */
export function withFeatureClaims(
  text: string,
  status: FeatureStatus,
  claims: readonly string[],
): string {
  const lines = withStatus(text, status).split('\n');
  const heading = lines.findIndex((line) => /^## Claims\s*$/.test(line));
  const added = claims.map((claim) => `- ${claim}`);
  if (heading < 0) return `${lines.join('\n').trimEnd()}\n\n## Claims\n\n${added.join('\n')}\n`;
  const last = lines.findLastIndex((line, index) => index > heading && line.startsWith('- '));
  const at = last < 0 ? heading + 1 : last + 1;
  const insert = last < 0 ? ['', ...added] : added;
  return [...lines.slice(0, at), ...insert, ...lines.slice(at)].join('\n');
}

/** Pure: the title a feature id reads as: `order-export` is "Order export". */
export function featureTitle(id: string): string {
  const words = id.split('-').join(' ');
  return `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
}

function withStatus(text: string, status: FeatureStatus): string {
  const frontmatter = /^---\n([\s\S]*?)\n---/.exec(text);
  if (!frontmatter) return text;
  const fields = frontmatter[1] ?? '';
  const next = /^status:.*$/m.test(fields)
    ? fields.replace(/^status:.*$/m, `status: ${status}`)
    : `${fields}\nstatus: ${status}`;
  return `---\n${next}\n---${text.slice(frontmatter[0].length)}`;
}
