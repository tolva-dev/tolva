import type { FileSystem } from '@tolva/plugin';

/** One MSBuild file read as text. */
export interface MsbuildFile {
  path: string;
  text: string;
}

const glob = '**/{Directory.Build.props,Directory.Build.targets,Directory.Packages.props,*.csproj}';
const limit = 200;
const directoryFiles = /(^|\/)Directory\.Build\.(props|targets)$/;

/** The repository's C# projects and Directory.Build and Directory.Packages files, up to a bound. */
export async function msbuildFiles(fs: FileSystem): Promise<MsbuildFile[]> {
  const paths = (await fs.glob(glob)).slice(0, limit);
  const texts = await Promise.all(paths.map((path) => fs.read(path)));
  return paths.flatMap((path, index) => {
    const text = texts[index];
    return text === undefined ? [] : [{ path, text }];
  });
}

/**
 * A property's value in the project, else in the Directory.Build files above it, nearest first, as
 * nested ones usually import the outer; the last element wins and conditions are not evaluated.
 */
export function propertyOf(
  name: string,
  project: MsbuildFile,
  files: readonly MsbuildFile[],
): string | undefined {
  return [project, ...ancestors(project, files)]
    .map((file) => valueIn(file.text, name))
    .find((value) => value !== undefined);
}

/** The line of the property's last element in the file, or the first. */
export function lineOf(name: string, file: MsbuildFile): number {
  const index = file.text.lastIndexOf(`<${name}`);
  return index === -1 ? 1 : file.text.slice(0, index).split('\n').length;
}

function valueIn(text: string, name: string): string | undefined {
  const element = new RegExp(String.raw`<${name}(?:\s[^>]*)?>([^<]*)</${name}>`, 'g');
  return [...text.matchAll(element)].at(-1)?.[1]?.trim();
}

/** Directory.Build files in the project's directory or above it, nearest first. */
function ancestors(project: MsbuildFile, files: readonly MsbuildFile[]): MsbuildFile[] {
  return files
    .filter((file) => directoryFiles.test(file.path))
    .filter((file) => project.path.startsWith(directoryOf(file.path)))
    .toSorted((a, b) => b.path.length - a.path.length);
}

function directoryOf(path: string): string {
  const slash = path.lastIndexOf('/');
  return slash === -1 ? '' : path.slice(0, slash + 1);
}
