// A forge: which origin URLs it owns, whose credential tolva acts with, and the client stages use.
// `RepoRef`, `Credential`, and `Forge` are the host's types, published in `@tolva/plugin`; the
// client below reads the default branch and leaves every other call to `client.ts`.
import {
  definePlugin,
  type Credential,
  type CredentialSources,
  type Forge,
  type ForgeProvider,
  type RepoRef,
} from '@tolva/plugin';
import { unsupported } from './client.ts';

const host = 'git.example.com';
const prefixes = [`https://${host}/`, `git@${host}:`];

/** `owner/name` from an https or ssh remote on this forge; plain string checks, no regex. */
function matches(url: string): RepoRef | undefined {
  const prefix = prefixes.find((each) => url.startsWith(each));
  if (!prefix) return undefined;
  const path = url.slice(prefix.length);
  const [owner, name, ...rest] = (path.endsWith('.git') ? path.slice(0, -4) : path).split('/');
  return owner && name && rest.length === 0 ? { owner, name } : undefined;
}

async function credential(_repo: RepoRef, sources: CredentialSources): Promise<Credential> {
  const settings = (sources.settings ?? {}) as { token?: string };
  const token = settings.token ?? sources.env.EXAMPLE_FORGE_TOKEN;
  if (!token) throw new Error(`set EXAMPLE_FORGE_TOKEN or forges.example-forge.token for ${host}`);
  const source = settings.token ? 'forges.example-forge.token' : 'EXAMPLE_FORGE_TOKEN';
  return { identity: { kind: 'user', source }, token: async () => token, description: source };
}

function open(repo: RepoRef, auth: Credential): Forge {
  const api = `https://${host}/api/v1/repos/${repo.owner}/${repo.name}`;
  const get = async <T>(path: string): Promise<T> => {
    const headers = { authorization: `token ${await auth.token()}` };
    return (await (await fetch(`${api}${path}`, { headers })).json()) as T;
  };
  return {
    ...unsupported,
    repo,
    name: 'Example Forge',
    web: {
      blob: `https://${host}/${repo.owner}/${repo.name}/src/{ref}/{path}`,
      commit: `https://${host}/${repo.owner}/${repo.name}/commit/{sha}`,
      line: '#L{start}',
      lines: '#L{start}-L{end}',
    },
    limits: { commentChars: 65_536 },
    defaultBranch: async () => (await get<{ default_branch: string }>('')).default_branch,
  };
}

export const exampleForge: ForgeProvider = {
  id: 'example-forge',
  matches,
  credential,
  open,
  cloneUrl: (slug) => `https://${host}/${slug}.git`,
  credentialEnvPrefixes: ['EXAMPLE_FORGE_'],
};

export default definePlugin({ name: 'tolva-plugin-example-forge', forges: [exampleForge] });
