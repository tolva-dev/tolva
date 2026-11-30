import {
  blobUpdates,
  keyedEntries,
  keyedUpdates,
  type ChangedLines,
  type DependencyUpdate,
  type Entry,
} from '@tolva/plugin';

const outside = '-';
const blockStart = /^<(dependency|plugin|parent|extension)>$/;
const blockEnd = /^(<\/(dependency|plugin|parent|extension)>|<modelVersion>.*)$/;
const groupLine = /^<groupId>([^<$]+)<\/groupId>$/;
const artifactLine = /^<artifactId>([^<$]+)<\/artifactId>$/;
const coordinates = /^[^:]+:[^:]+$/;
const literalVersion = /^<version>([^<$]+)<\/version>$/;
const anyVersion = /^<version>([^<]+)<\/version>$/;
const exclusions = /<exclusions>[\s\S]*?<\/exclusions>/g;
const propertiesBlock = /<properties>([\s\S]*?)<\/properties>/g;
const property = /<([A-Za-z_][\w.-]*)>([^<]*)<\/\1>/g;
const reference = /\$\{([^}]+)\}/g;

/**
 * Version bumps in pom.xml `<dependency>`, `<plugin>`, `<parent>`, and `<extension>` blocks, named
 * `group:artifact`. With both whole files, every block is compared and a `${property}` version is
 * resolved from the file's `<properties>`; otherwise a literal version is named by the lines
 * before it in the same hunk.
 */
export function pomUpdates(file: ChangedLines): DependencyUpdate[] {
  const updates =
    blobUpdates(file, 'maven', pomEntries) ??
    keyedUpdates(file, 'maven', { key: blockKey, version: literalVersion });
  return updates.filter(({ name }) => coordinates.test(name));
}

function pomEntries(text: string): Entry[] {
  const properties = new Map(
    [...text.matchAll(propertiesBlock)].flatMap(([, block = '']) =>
      [...block.matchAll(property)].map(([, key = '', value = '']) => [key, value.trim()] as const),
    ),
  );
  const blocks = text.replace(exclusions, '');
  return keyedEntries(blocks, { key: blockKey, version: anyVersion }, outside).flatMap(
    ([name, version]) => {
      const resolved = version.replace(reference, (_, key: string) => properties.get(key) ?? '$');
      return resolved.includes('$') ? [] : [[name, resolved] as const];
    },
  );
}

/** The `group:artifact` so far: a plugin's group defaults to org.apache.maven.plugins. */
function blockKey(line: string, current: string): string | undefined {
  const start = blockStart.exec(line)?.[1];
  if (start) return start === 'plugin' ? 'org.apache.maven.plugins:' : ':';
  if (blockEnd.test(line)) return outside;
  if (current === outside) return undefined;
  const [group = '', artifact = ''] = current.split(':');
  const newGroup = groupLine.exec(line)?.[1];
  if (newGroup) return `${newGroup}:${artifact}`;
  const newArtifact = artifactLine.exec(line)?.[1];
  return newArtifact ? `${group}:${newArtifact}` : undefined;
}
