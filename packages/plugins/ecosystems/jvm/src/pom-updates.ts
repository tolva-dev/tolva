import { keyedUpdates, type ChangedLines, type DependencyUpdate } from '@tolva/plugin';

const outside = '-';
const blockStart = /^<(dependency|plugin|parent|extension)>$/;
const blockEnd = /^(<\/(dependency|plugin|parent|extension)>|<modelVersion>.*)$/;
const groupLine = /^<groupId>([^<$]+)<\/groupId>$/;
const artifactLine = /^<artifactId>([^<$]+)<\/artifactId>$/;
const coordinates = /^[^:]+:[^:]+$/;

/**
 * Version bumps in pom.xml `<dependency>`, `<plugin>`, `<parent>`, and `<extension>` blocks, named
 * `group:artifact` by the lines before the version in the same hunk. A version set through a
 * property is not read: the diff does not show which artifacts use the property.
 */
export function pomUpdates(file: ChangedLines): DependencyUpdate[] {
  return keyedUpdates(file, 'maven', {
    key: blockKey,
    version: /^<version>([^<$]+)<\/version>$/,
  }).filter(({ name }) => coordinates.test(name));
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
