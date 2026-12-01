export type Environment = Record<string, string | undefined>;

/**
 * The environment an agent CLI runs with: what it needs to start and log in, never forge
 * credentials. `extra` names further variables the owner passes through on purpose; `auth` holds
 * the prefixes of the agent's own login and configuration, which its runner declares. `denied`
 * adds the credential prefixes the loaded forges declare to `deniedEnvPrefixes`, which always hold.
 */
export function agentEnv(
  parent: Environment,
  extra: readonly string[] = [],
  auth: readonly string[] = [],
  denied: readonly string[] = [],
): Record<string, string> {
  const allowed = { extra, auth, denied: [...deniedEnvPrefixes, ...denied] };
  return Object.fromEntries(
    Object.entries(parent).filter(
      (entry): entry is [string, string] => entry[1] !== undefined && passes(entry[0], allowed),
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

/**
 * Credential prefixes no agent environment ever carries, whichever forges are loaded: git's and
 * tolva's own, and the forges' common ones, so a forge plugin that declares too little weakens nothing.
 */
export const deniedEnvPrefixes: readonly string[] = ['GIT_', 'TOLVA_', 'GH_', 'GITHUB_', 'GITLAB_'];

const deniedNames = ['SSH_AUTH_SOCK'];
const secret = /TOKEN|SECRET|KEY|PASSWORD|CREDENTIAL/i;

interface Allowed {
  extra: readonly string[];
  auth: readonly string[];
  denied: readonly string[];
}

function passes(name: string, allowed: Allowed) {
  if (isDenied(name, allowed.denied)) return false;
  return startsWithAny(name, allowed.auth) || allowed.extra.includes(name) || base(name);
}

function isDenied(name: string, prefixes: readonly string[]): boolean {
  const upper = name.toUpperCase();
  const upperPrefixes = prefixes.map((prefix) => prefix.toUpperCase());
  return deniedNames.includes(upper) || startsWithAny(upper, upperPrefixes);
}

function base(name: string): boolean {
  const listed = agentEnvNames.includes(name) || startsWithAny(name, agentEnvPrefixes);
  return listed && !secret.test(name);
}

function startsWithAny(name: string, prefixes: readonly string[]): boolean {
  return prefixes.some((prefix) => name.startsWith(prefix));
}
