/** What a masked value shows in place of the secret. */
export const maskText = '••••••••';

/** Names of fields that hold a secret; a path or file naming where one is kept is not one. */
const secretKey =
  /token|secret|password|passphrase|credential|private.?key|api.?key|webhook|^key$/i;
const pointer = /(path|file|env)$/i;

/** Notifier channels keep their own settings (a URL, a secret); only these say which channel. */
const channelFields = new Set(['notifier', 'name']);

/**
 * A config value safe to show: every secret field replaced, every URL cut to its origin (a webhook
 * URL is a credential), and a notifier channel's own settings hidden. Only shape is kept.
 */
export function masked(value: unknown, key = '', parent = ''): unknown {
  if (value === null || value === undefined) return value;
  if (isSecretKey(key)) return maskText;
  if (Array.isArray(value)) return value.map((item) => masked(item, key, key));
  if (typeof value === 'object') return maskedRecord(value, key, parent);
  return typeof value === 'string' ? maskedUrl(value) : value;
}

function maskedRecord(record: object, key: string, parent: string): Record<string, unknown> {
  const channel = parent === 'channels';
  return Object.fromEntries(
    Object.entries(record).map(([field, item]) => [
      field,
      channel && !channelFields.has(field) ? maskText : masked(item, field, key),
    ]),
  );
}

function isSecretKey(key: string): boolean {
  return secretKey.test(key) && !pointer.test(key);
}

/** `https://hooks.example.com/T0/B0/xyz` shows as `https://hooks.example.com/••••••••`. */
function maskedUrl(text: string): string {
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) return text;
  try {
    const url = new URL(text);
    const hidden = url.username || url.password || url.search || url.hash || url.pathname !== '/';
    return hidden ? `${url.protocol}//${url.host}/${maskText}` : `${url.protocol}//${url.host}`;
  } catch {
    return maskText;
  }
}
