import { replaceLine, type FileEdit, type FixContext, type Signal } from '@tolva/core';

export const replacementRunners: Record<string, string> = {
  'ubuntu-18.04': 'ubuntu-24.04',
  'ubuntu-20.04': 'ubuntu-24.04',
  'macos-10.15': 'macos-15',
  'macos-11': 'macos-15',
  'macos-12': 'macos-15',
  'macos-13': 'macos-15',
  'windows-2016': 'windows-2025',
  'windows-2019': 'windows-2025',
};

const commandFiles: Record<string, string> = {
  'set-output': 'GITHUB_OUTPUT',
  'save-state': 'GITHUB_STATE',
  'set-env': 'GITHUB_ENV',
  'add-path': 'GITHUB_PATH',
};

export function rewriteCommand(line: string): string | undefined {
  const echo = line.indexOf('echo ');
  if (echo === -1) return undefined;
  const message = unquote(line.slice(echo + 5).trim());
  if (!message?.startsWith('::')) return undefined;
  const separator = message.indexOf('::', 2);
  if (separator === -1) return undefined;
  const [command = '', parameter = ''] = message.slice(2, separator).split(' ');
  const value = message.slice(separator + 2);
  const file = commandFiles[command];
  if (!file) return undefined;
  const prefix = line.slice(0, echo);
  if (command === 'add-path') return `${prefix}echo "${value}" >> "$${file}"`;
  if (!parameter.startsWith('name=')) return undefined;
  return `${prefix}echo "${parameter.slice(5)}=${value}" >> "$${file}"`;
}

export async function rewriteLine(
  signal: Signal,
  { fs }: FixContext,
  rewrite: (line: string) => string | undefined,
) {
  const path = signal.location?.path;
  const line = signal.location?.startLine;
  const text = path ? await fs.read(path) : undefined;
  if (!path || !line || text === undefined) return [];
  let changed = false;
  const next = replaceLine(text, line, (current) => {
    const rewritten = rewrite(current);
    changed = rewritten !== undefined && rewritten !== current;
    return rewritten ?? current;
  });
  return changed ? ([{ path, content: next }] satisfies FileEdit[]) : [];
}

export function replaceRunner(line: string): string | undefined {
  const image = Object.keys(replacementRunners).find((name) => line.includes(name));
  return image ? line.replace(image, replacementRunners[image] ?? image) : undefined;
}

function unquote(text: string): string | undefined {
  const quote = text[0];
  if (quote !== '"' && quote !== "'") return text;
  return text.endsWith(quote) && text.length > 1 ? text.slice(1, -1) : undefined;
}
