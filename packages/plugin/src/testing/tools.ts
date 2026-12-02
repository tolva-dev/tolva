import type { UpstreamTools } from '../dependency-updates.ts';
import type { ToolSource } from '../tools.ts';

/** What a fake tool prints, as stdout alone or with the files it writes under `{output}`. */
export type FakeToolOutput = string | { stdout?: string; files?: Record<string, string> };

/**
 * A tool source that prints the given output per tool name, or per name and first argument
 * (`tolva-metrics history`) where one is listed; a tool not listed is missing.
 */
export function toolsOf(outputs: Record<string, FakeToolOutput>): ToolSource {
  return {
    missing: async (tool) =>
      tool.name in outputs ? undefined : `${tool.name} ${tool.version} is not installed`,
    run: async (tool) =>
      toolOutput(outputs[`${tool.name} ${tool.run[0]}`] ?? outputs[tool.name] ?? ''),
  };
}

/** Upstream tools whose fetch answers recorded responses by URL and rejects anything else. */
export function recordedTools(
  responses: Record<string, unknown>,
): UpstreamTools & { urls: string[] } {
  const urls: string[] = [];
  const fetch = async (url: string) => {
    urls.push(url);
    if (!(url in responses)) throw new Error(`GET ${url}: 404`);
    const body = responses[url];
    return body instanceof Uint8Array ? body : new TextEncoder().encode(JSON.stringify(body));
  };
  const offline = () => Promise.reject(new Error('not recorded'));
  return { fetch, run: offline, compare: offline, urls };
}

function toolOutput(output: FakeToolOutput) {
  const { stdout = '', files = {} } = typeof output === 'string' ? { stdout: output } : output;
  return { exitCode: 0, stdout, files: new Map(Object.entries(files)) };
}
