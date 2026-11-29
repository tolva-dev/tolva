export type Environment = Record<string, string | undefined>;

/**
 * The environment an agent CLI runs with: what it needs to start and log in, never forge
 * credentials. `extra` names further variables the owner passes through on purpose; `auth` holds
 * the prefixes of the agent's own login and configuration, which its runner declares.
 */
export function agentEnv(
  parent: Environment,
  extra: readonly string[] = [],
  auth: readonly string[] = [],
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(parent).filter(
      (entry): entry is [string, string] =>
        entry[1] !== undefined && passes(entry[0], { extra, auth }),
    ),
  );
}

export const agentEnvNames = [
  'PATH',
  'HOME',
  'USER',
  'LOGNAME',
  'SHELL',
  'TMPDIR',
  'TMP',
  'TEMP',
  'LANG',
  'LANGUAGE',
  'TZ',
  'TERM',
  'COLORTERM',
  'NO_COLOR',
  'FORCE_COLOR',
  'HTTP_PROXY',
  'HTTPS_PROXY',
  'ALL_PROXY',
  'NO_PROXY',
  'http_proxy',
  'https_proxy',
  'all_proxy',
  'no_proxy',
  'SSL_CERT_FILE',
  'SSL_CERT_DIR',
  'NODE_EXTRA_CA_CERTS',
  'NODE_OPTIONS',
  'NODE_USE_ENV_PROXY',
  'USERPROFILE',
  'APPDATA',
  'LOCALAPPDATA',
  'SYSTEMROOT',
  'COMSPEC',
  'PATHEXT',
];

export const agentEnvPrefixes = ['LC_', 'XDG_'];

const forge = /^(GH|GITHUB|GITLAB|GIT|TOLVA)_|^SSH_AUTH_SOCK$/i;
const secret = /TOKEN|SECRET|KEY|PASSWORD|CREDENTIAL/i;

function passes(name: string, allowed: { extra: readonly string[]; auth: readonly string[] }) {
  if (forge.test(name)) return false;
  return startsWithAny(name, allowed.auth) || allowed.extra.includes(name) || base(name);
}

function base(name: string): boolean {
  const listed = agentEnvNames.includes(name) || startsWithAny(name, agentEnvPrefixes);
  return listed && !secret.test(name);
}

function startsWithAny(name: string, prefixes: readonly string[]): boolean {
  return prefixes.some((prefix) => name.startsWith(prefix));
}
