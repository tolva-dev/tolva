const dependency = /<dependency\s[^>]*\bid="([^"]+)"/g;
const repository = /<repository\s[^>]*\burl="([^"]+)"[^>]*\bcommit="([0-9a-f]+)"/;

/** Notes from both versions' nuspec: dependencies the new one adds, and a source compare link. */
export function nuspecNotes(before?: string, after?: string): string[] {
  if (!after) return ['nuspec lookup failed'];
  const added = dependencies(after).filter((id) => !dependencies(before ?? '').includes(id));
  return [
    ...(added.length > 0 ? [`adds dependencies: ${added.join(', ')}`] : []),
    ...compareLink(before ?? '', after),
  ];
}

function dependencies(nuspec: string): string[] {
  return [...new Set([...nuspec.matchAll(dependency)].map((match) => match[1] ?? ''))];
}

function compareLink(before: string, after: string): string[] {
  const [from, to] = [before, after].map((nuspec) => repository.exec(nuspec));
  const url = to?.[1]?.replace(/\.git$/, '');
  if (!from?.[2] || !to?.[2] || !url?.startsWith('https://github.com/')) return [];
  return [`source: ${url}/compare/${from[2]}...${to[2]}`];
}
