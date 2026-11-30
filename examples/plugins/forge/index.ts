// A forge: which origin URLs it owns, whose credential tolva acts with, and the client stages use.
// `Repo`, `Credential`, and `Forge` are the host's types (`@tolva/forge`, not published yet); the
// shapes below mirror the parts this example fills in, and tolva checks them structurally.
import { definePlugin, type CredentialSources, type ForgeProvider } from '@tolva/plugin';

interface Repo {
  owner: string;
  name: string;
}

interface Credential {
  identity: { kind: 'user'; source: string };
  token: () => Promise<string>;
  description: string;
}

/** A small part of the host's `Forge`; a real forge implements all of it. */
interface ForgeClient {
  repo: Repo;
  defaultBranch(): Promise<string>;
}

const host = 'git.example.com';
const remote = new RegExp(`^(?:https://${host}/|git@${host}:)([^/]+)/([^/]+?)(?:\\.git)?$`);

function matches(url: string): Repo | undefined {
  const [, owner, name] = remote.exec(url) ?? [];
  return owner && name ? { owner, name } : undefined;
}

async function credential(_repo: Repo, sources: CredentialSources): Promise<Credential> {
  const settings = (sources.settings ?? {}) as { token?: string };
  const token = settings.token ?? sources.env.EXAMPLE_FORGE_TOKEN;
  if (!token) throw new Error(`set EXAMPLE_FORGE_TOKEN or example-forge.token for ${host}`);
  const source = settings.token ? 'example-forge.token' : 'EXAMPLE_FORGE_TOKEN';
  return { identity: { kind: 'user', source }, token: async () => token, description: source };
}

function open(repo: Repo, auth: Credential): ForgeClient {
  const api = `https://${host}/api/v1/repos/${repo.owner}/${repo.name}`;
  return {
    repo,
    defaultBranch: async () => {
      const headers = { authorization: `token ${await auth.token()}` };
      const body = (await (await fetch(api, { headers })).json()) as { default_branch: string };
      return body.default_branch;
    },
  };
}

export const exampleForge: ForgeProvider<Repo, Credential, ForgeClient> = {
  id: 'example-forge',
  matches,
  credential,
  open,
  cloneUrl: (slug) => `https://${host}/${slug}.git`,
};

export default definePlugin({ name: 'tolva-plugin-example-forge', forges: [exampleForge] });
