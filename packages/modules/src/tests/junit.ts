export interface TestCase {
  name: string;
  classname: string;
  file: string | undefined;
  seconds: number;
}

const entities: Record<string, string> = {
  '&gt;': '>',
  '&lt;': '<',
  '&quot;': '"',
  '&apos;': "'",
  '&amp;': '&',
};

/** Test cases with their durations from JUnit XML; attributes only, so it needs no XML parser. */
export function parseJunit(xml: string): TestCase[] {
  return xml
    .split('<testcase')
    .slice(1)
    .map((chunk) => attributes(chunk.slice(0, chunk.indexOf('>'))))
    .map((attrs) => ({
      name: attrs.name ?? '',
      classname: attrs.classname ?? '',
      file: attrs.file,
      seconds: Number(attrs.time ?? 0),
    }));
}

function attributes(tag: string): Record<string, string> {
  return Object.fromEntries(
    [...tag.matchAll(/(\w+)="([^"]*)"/g)].map((match) => [match[1], decode(match[2] ?? '')]),
  );
}

function decode(text: string): string {
  return text.replaceAll(/&(?:gt|lt|quot|apos|amp);/g, (entity) => entities[entity] ?? entity);
}
