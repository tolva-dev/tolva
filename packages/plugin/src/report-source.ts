import type { ArtifactFiles, ArtifactSource } from './contract.ts';
import type { ReportFormat } from './providers.ts';
import type { ReportSource } from './reports.ts';

export const noReports: ReportSource = { read: async () => [] };

/** Reads each artifact file with the first format of that artifact that recognizes it. */
export function reportSource(
  artifacts: ArtifactSource,
  formats: readonly ReportFormat[],
): ReportSource {
  return {
    read: async (artifact) => {
      const files = (await artifacts.get(artifact)) ?? new Map<string, string>();
      const own = formats.filter((format) => format.artifact === artifact);
      return recordsOf(files, own) as never;
    },
  };
}

/** The repository file a report path names: the longest suffix of it that is a known file. */
export function relativeTo(path: string, files: ReadonlySet<string>): string | undefined {
  const segments = path.replaceAll('\\', '/').split('/').filter(Boolean);
  return segments
    .map((_, index) => segments.slice(index).join('/'))
    .find((candidate) => files.has(candidate));
}

function recordsOf(files: ArtifactFiles, formats: readonly ReportFormat[]): unknown[] {
  return [...files.entries()].flatMap(([path, text]) => {
    const format = formats.find((each) => each.sniff(path, text));
    return format ? safely(() => format.parse(text)) : [];
  });
}

function safely(parse: () => unknown[]): unknown[] {
  try {
    return parse();
  } catch {
    return [];
  }
}
