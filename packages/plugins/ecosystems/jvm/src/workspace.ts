import { posix } from 'node:path';
import type { FileSystem, WorkspacePackage } from '@tolva/plugin';

const settingsFiles = ['settings.gradle', 'settings.gradle.kts'];
const buildFiles = ['build.gradle', 'build.gradle.kts'];

/** The subprojects of a Gradle build, then the modules of a Maven reactor, that hold a build file. */
export async function jvmWorkspace(fs: FileSystem): Promise<WorkspacePackage[]> {
  const [gradle, maven] = await Promise.all([gradleProjects(fs), mavenModules(fs)]);
  const seen = new Set(gradle.map((member) => member.path));
  return [...gradle, ...maven.filter((member) => !seen.has(member.path))];
}

async function gradleProjects(fs: FileSystem): Promise<WorkspacePackage[]> {
  const settings = await Promise.all(settingsFiles.map((file) => fs.read(file)));
  const names = [...new Set(settings.flatMap((text) => (text ? includedProjects(text) : [])))];
  const members = await Promise.all(names.map((name) => gradleProject(fs, name)));
  return members.flatMap((member) => member ?? []).toSorted((a, b) => a.path.localeCompare(b.path));
}

async function gradleProject(fs: FileSystem, name: string) {
  const path = name.split(':').filter(Boolean).join('/');
  const builds = await Promise.all(buildFiles.map((file) => fs.read(posix.join(path, file))));
  const text = builds.find((build) => build !== undefined);
  return path && text !== undefined
    ? { name, path, dependsOn: projectReferences(text) }
    : undefined;
}

/** Project paths of `include(':a', ':b:c')` and `include 'a'`, each with a leading colon. */
function includedProjects(text: string): string[] {
  const calls = [
    ...text.matchAll(/\binclude\s*\(([^)]*)\)|\binclude\s+((?:["'][^"'\n]+["']\s*,?\s*)+)/g),
  ];
  return calls
    .flatMap((call) => quoted(call[1] ?? call[2] ?? ''))
    .map((name) => (name.startsWith(':') ? name : `:${name}`));
}

function projectReferences(text: string): string[] {
  const references = [...text.matchAll(/\bproject\s*\(\s*(?:path\s*[:=]\s*)?["']([^"']+)["']/g)];
  return [...new Set(references.flatMap((reference) => reference[1] ?? []))].toSorted();
}

async function mavenModules(fs: FileSystem): Promise<WorkspacePackage[]> {
  const root = await fs.read('pom.xml');
  const paths = [
    ...new Set(blocks(root ?? '', 'modules').flatMap((block) => tags(block, 'module'))),
  ]
    .map((path) => posix.normalize(path).replace(/\/+$/, ''))
    .filter((path) => path !== '.' && !path.startsWith('..'));
  const members = await Promise.all(
    paths.map(async (path) => ({ path, text: await fs.read(posix.join(path, 'pom.xml')) })),
  );
  return members
    .flatMap(({ path, text }) => (text === undefined ? [] : [mavenModule(path, text)]))
    .toSorted((a, b) => a.path.localeCompare(b.path));
}

function mavenModule(path: string, text: string): WorkspacePackage {
  const project = withoutBlocks(text, [
    'parent',
    'dependencyManagement',
    'dependencies',
    'build',
    'profiles',
  ]);
  const name = tags(project, 'artifactId')[0] ?? path;
  const own = withoutBlocks(text, ['dependencyManagement', 'build', 'profiles']);
  const dependencies = blocks(own, 'dependencies').flatMap((block) => tags(block, 'artifactId'));
  return { name, path, dependsOn: [...new Set(dependencies)].toSorted() };
}

function blocks(text: string, tag: string): string[] {
  const pattern = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'g');
  return [...text.matchAll(pattern)].map((match) => match[1] ?? '');
}

function withoutBlocks(text: string, names: string[]): string {
  return names.reduce(
    (rest, tag) => rest.replace(new RegExp(`<${tag}>[\\s\\S]*?</${tag}>`, 'g'), ''),
    withoutComments(text),
  );
}

/** The text outside `<!-- … -->`; an unclosed comment runs to the end. */
function withoutComments(text: string): string {
  const [first = '', ...rest] = text.split('<!--');
  return [
    first,
    ...rest.map((part) => (part.includes('-->') ? part.slice(part.indexOf('-->') + 3) : '')),
  ].join('');
}

function tags(text: string, tag: string): string[] {
  return blocks(text, tag)
    .map((value) => value.trim())
    .filter(Boolean);
}

function quoted(text: string): string[] {
  return [...text.matchAll(/["']([^"']+)["']/g)].flatMap((match) => match[1] ?? []);
}
