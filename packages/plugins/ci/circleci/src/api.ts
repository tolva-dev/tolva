export const apiBase = 'https://circleci.com/api/v2';

export interface CircleciApi {
  /** A GET of the v2 API, by path below `apiBase`. */
  json<T>(path: string): Promise<T>;
  /** A GET of an artifact's absolute download URL. */
  bytes(url: string): Promise<Uint8Array>;
}

/** Hosts the token is sent to over https: the API and the artifact store, never elsewhere. */
const tokenHosts = /(^|\.)(circleci\.com|circle-artifacts\.com)$/;

export function circleciApi(token: string | undefined, fetch = globalThis.fetch): CircleciApi {
  const get = async (url: string) => {
    const response = await fetch(url, { method: 'GET', headers: headersFor(url, token) });
    if (!response.ok)
      throw new Error(`CircleCI GET ${new URL(url).pathname} failed: ${response.status}`);
    return response;
  };
  return {
    json: async <T>(path: string) => (await (await get(`${apiBase}${path}`)).json()) as T,
    bytes: async (url) => new Uint8Array(await (await get(url)).arrayBuffer()),
  };
}

function headersFor(url: string, token: string | undefined): Record<string, string> {
  const { protocol, hostname } = new URL(url);
  const trusted = token && protocol === 'https:' && tokenHosts.test(hostname);
  return { accept: 'application/json', ...(trusted && { 'Circle-Token': token }) };
}
