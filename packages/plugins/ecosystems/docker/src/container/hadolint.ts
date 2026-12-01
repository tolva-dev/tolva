import {
  anchored,
  withFiles,
  type AnchoredFinding,
  type FileSystem,
  type LineFinding,
  type Provider,
  type Severity,
  type ToolRequirement,
} from '@tolva/plugin';
import { dockerfilePattern } from './dockerfiles.ts';

/**
 * hadolint at a pinned version (a release binary; there is no npm or PyPI package). It parses
 * Dockerfiles and runs nothing from them; `--no-fail` leaves a non-zero exit for real failures.
 */
export const hadolintTool: ToolRequirement = {
  name: 'hadolint',
  version: '2.15.1',
  releases: { registry: 'github', name: 'hadolint/hadolint' },
  launcher: 'binary',
  run: ['-f', 'json', '--no-fail', '--no-color'],
};

const configs = ['.hadolint.yaml', '.hadolint.yml'];
const levels: Record<string, Severity> = { error: 'high', warning: 'medium' };

/** hadolint's findings over every Dockerfile, with the repository's `.hadolint.yaml` if it has one. */
export const hadolint: Provider<AnchoredFinding<LineFinding>[]> = {
  id: 'hadolint',
  appliesTo: (facts) => facts.packageManagers.includes('docker'),
  requires: { tools: [hadolintTool] },
  run: async ({ tools, fs }) => {
    const paths = await fs.glob(dockerfilePattern);
    if (paths.length === 0) return [];
    const config = await firstPresent(configs, fs);
    const tool = { ...hadolintTool, run: [...hadolintTool.run, ...configArgs(config)] };
    const output = await tools.run(withFiles(tool, paths));
    if (output.exitCode !== 0) throw new Error(`hadolint exited with ${output.exitCode}`);
    return anchored(parseHadolintJson(output.stdout), fs);
  },
};

/** The findings of `hadolint -f json`. */
export function parseHadolintJson(text: string): LineFinding[] {
  const records = JSON.parse(text) as HadolintRecord[];
  return records.map((record) => ({
    path: record.file,
    line: record.line,
    code: record.code,
    message: record.message,
    severity: levels[record.level] ?? 'low',
  }));
}

async function firstPresent(paths: string[], fs: FileSystem): Promise<string | undefined> {
  const texts = await Promise.all(paths.map((path) => fs.read(path)));
  return paths.find((_, index) => texts[index] !== undefined);
}

function configArgs(config: string | undefined): string[] {
  return config ? ['--config', `{root}/${config}`] : [];
}

interface HadolintRecord {
  file: string;
  line: number;
  code: string;
  level: string;
  message: string;
}
