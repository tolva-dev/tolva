import type { TestCase } from '@tolva/plugin';

const flakyMarkers = ['<flakyFailure', '<flakyError', '<rerunFailure', '<rerunError'];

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
    .map((chunk) => {
      const tagEnd = chunk.indexOf('>');
      const attrs = attributes(chunk.slice(0, tagEnd));
      const body =
        chunk[tagEnd - 1] === '/' ? '' : chunk.slice(tagEnd, chunk.indexOf('</testcase>'));
      return {
        name: attrs.name ?? '',
        classname: attrs.classname ?? '',
        file: attrs.file,
        seconds: Number(attrs.time ?? 0),
        failed: body.includes('<failure') || body.includes('<error'),
        retried: flakyMarkers.some((marker) => body.includes(marker)),
      };
    });
}

function attributes(tag: string): Record<string, string> {
  return Object.fromEntries(
    [...tag.matchAll(/(\w+)="([^"]*)"/g)].map((match) => [match[1], decode(match[2] ?? '')]),
  );
}

function decode(text: string): string {
  return text.replaceAll(/&(?:gt|lt|quot|apos|amp);/g, (entity) => entities[entity] ?? entity);
}
