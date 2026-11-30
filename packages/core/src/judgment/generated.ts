import { matchesGlob } from 'node:path';
import type { Ecosystem } from '../contracts/plugin.ts';
import type { IsTestFile } from '../model/test-files.ts';

/** Lockfiles of package managers no ecosystem covers yet. */
const sharedLockfiles = ['Package.resolved'];

const documentationExtensions = ['.md', '.mdx', '.markdown', '.rst', '.adoc'];
const documentationRoots = new Set(['docs', 'doc', 'documentation']);

/**
 * Paths the diff budget leaves out: tests, documentation, generated files, and lockfiles. A budget
 * bounds how much product code a person has to review; test weakening has its own checks.
 */
export function outsideBudget(
  gitattributes: string | undefined,
  lockfiles: readonly string[],
  isTest: IsTestFile,
): (path: string) => boolean {
  const generated = generatedPaths(gitattributes, lockfiles);
  const documented = attributePatterns(gitattributes, isDocumentation);
  return (path) =>
    isTest(path) ||
    generated(path) ||
    isDocumentationPath(path) ||
    documented.some((pattern) => matches(path, pattern));
}

/**
 * Paths people do not write: lockfiles by name (the ecosystems' and shared ones), and files
 * `.gitattributes` marks `linguist-generated`. The attributes come from the base branch, so a change
 * cannot exempt its own files.
 */
export function generatedPaths(
  gitattributes: string | undefined,
  lockfiles: readonly string[] = [],
): (path: string) => boolean {
  const patterns = attributePatterns(gitattributes, isGenerated);
  const names = new Set([...lockfiles, ...sharedLockfiles]);
  return (path) =>
    names.has(path.split('/').at(-1) ?? path) || patterns.some((pattern) => matches(path, pattern));
}

/** The lockfile names the ecosystems declare. */
export function lockfileNames(ecosystems: readonly Ecosystem[]): string[] {
  return ecosystems.flatMap((ecosystem) => ecosystem.lockfiles ?? []).map((spec) => spec.path);
}

function attributePatterns(
  gitattributes: string | undefined,
  wanted: (attribute: string) => boolean,
): string[] {
  return (gitattributes ?? '')
    .split('\n')
    .map((line) => line.trim().split(/\s+/))
    .filter(
      ([pattern, ...attributes]) => pattern && !pattern.startsWith('#') && attributes.some(wanted),
    )
    .map(([pattern = '']) => pattern);
}

function isDocumentationPath(path: string): boolean {
  const name = path.toLowerCase();
  return (
    documentationRoots.has(name.split('/')[0] ?? '') ||
    documentationExtensions.some((extension) => name.endsWith(extension))
  );
}

function isDocumentation(attribute: string): boolean {
  return attribute === 'linguist-documentation' || attribute === 'linguist-documentation=true';
}

function isGenerated(attribute: string): boolean {
  return attribute === 'linguist-generated' || attribute === 'linguist-generated=true';
}

/** gitattributes patterns without a slash match a file name anywhere; others match from the root. */
function matches(path: string, pattern: string): boolean {
  if (!pattern.includes('/')) return matchesGlob(path.split('/').at(-1) ?? path, pattern);
  return matchesGlob(path, pattern.replace(/^\//, ''));
}
