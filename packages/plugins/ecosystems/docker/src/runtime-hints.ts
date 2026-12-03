import type { RuntimeHinter } from '@tolva/plugin';

/** The root Dockerfile's `HEALTHCHECK`, when it probes a local URL the host can probe too. */
export const healthcheckHints: RuntimeHinter = {
  id: 'dockerfile-healthcheck',
  async hints(fs) {
    const health = healthcheckOf((await fs.read('Dockerfile')) ?? '');
    return health ? { health } : {};
  },
};

const localUrl = /https?:\/\/(localhost|127\.0\.0\.1)[:/]/;

/** `HEALTHCHECK --interval=5s CMD curl -f http://localhost:3000/health || exit 1` → the command. */
export function healthcheckOf(dockerfile: string): string | undefined {
  const line = dockerfile
    .replace(/\\\r?\n/g, ' ')
    .split(/\r?\n/)
    .find((text) => /^\s*HEALTHCHECK\s/i.test(text));
  const command = commandOf(/\bCMD\s+(.+)$/i.exec(line ?? '')?.[1]?.trim() ?? '');
  const probe = command?.replace(/\s*\|\|\s*exit\s+1\s*$/, '').trim();
  return probe && localUrl.test(probe) && !probe.includes('\n') ? probe : undefined;
}

function commandOf(text: string): string | undefined {
  if (!text.startsWith('[')) return text || undefined;
  const words = parseWords(text);
  if (!words) return undefined;
  const [form, ...rest] = words;
  return form === 'CMD-SHELL' ? rest[0] : form === 'CMD' ? rest.join(' ') : undefined;
}

function parseWords(text: string): string[] | undefined {
  try {
    const words: unknown = JSON.parse(text);
    return Array.isArray(words) && words.every((word) => typeof word === 'string')
      ? words
      : undefined;
  } catch {
    return undefined;
  }
}
