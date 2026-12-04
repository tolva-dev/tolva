import { apiBase } from './api.ts';

export const sha = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678';
const store = 'https://output.circle-artifacts.com/output/job/5d0b';

/** Recorded CircleCI v2 responses for `gh/o/r`, trimmed to the fields tolva reads and a few more. */
export const recorded: Record<string, unknown> = {
  [`${apiBase}/project/gh/o/r/pipeline`]: {
    next_page_token: 'page-2',
    items: [
      {
        id: 'p-other',
        number: 43,
        state: 'created',
        created_at: '2026-11-29T10:00:00.000Z',
        vcs: { revision: 'f'.repeat(40), branch: 'main' },
      },
    ],
  },
  [`${apiBase}/project/gh/o/r/pipeline?page-token=page-2`]: {
    next_page_token: null,
    items: [
      {
        id: 'p-rerun',
        number: 42,
        state: 'created',
        created_at: '2026-11-28T10:05:00.000Z',
        vcs: { revision: sha, branch: 'main' },
      },
      {
        id: 'p-first',
        number: 41,
        state: 'created',
        created_at: '2026-11-28T10:00:00.000Z',
        vcs: { revision: sha, branch: 'main' },
      },
    ],
  },
  [`${apiBase}/pipeline/p-rerun/workflow`]: { next_page_token: null, items: [] },
  [`${apiBase}/pipeline/p-first/workflow`]: {
    next_page_token: null,
    items: [{ id: 'w-1', name: 'build', status: 'success', pipeline_id: 'p-first' }],
  },
  [`${apiBase}/workflow/w-1/job`]: {
    next_page_token: null,
    items: [
      { id: 'j-1', job_number: 101, name: 'test', status: 'success', type: 'build' },
      { id: 'j-2', job_number: 102, name: 'lint', status: 'success', type: 'build' },
      { id: 'j-3', name: 'hold', status: 'success', type: 'approval' },
    ],
  },
  [`${apiBase}/project/gh/o/r/101/artifacts`]: {
    next_page_token: null,
    items: [
      { path: 'tolva-coverage/lcov.info', node_index: 0, url: `${store}/101/lcov.info` },
      { path: 'tolva-tests/junit.xml', node_index: 0, url: `${store}/101/junit.xml` },
      { path: 'tolva-tests/junit.xml', node_index: 1, url: `${store}/101/1/junit.xml` },
      { path: 'screenshots/home.png', node_index: 0, url: `${store}/101/home.png` },
    ],
  },
  [`${apiBase}/project/gh/o/r/102/artifacts`]: {
    next_page_token: 'artifacts-2',
    items: [
      { path: 'tolva-findings/lint.sarif', node_index: 0, url: `${store}/102/lint.sarif` },
      { path: 'tolva-measure/tolva-measure.json', node_index: 0, url: `${store}/102/m.json` },
    ],
  },
  [`${apiBase}/project/gh/o/r/102/artifacts?page-token=artifacts-2`]: {
    next_page_token: null,
    items: [
      {
        path: 'tolva-measure/tolva-tools/0a1b.json',
        node_index: 0,
        url: `${store}/102/tools/0a1b.json`,
      },
    ],
  },
  [`${store}/101/lcov.info`]: 'SF:src/a.ts\nDA:1,1\nend_of_record\n',
  [`${store}/101/junit.xml`]: '<testsuite name="node 0"/>',
  [`${store}/101/1/junit.xml`]: '<testsuite name="node 1"/>',
  [`${store}/102/lint.sarif`]: '{"runs":[]}',
  [`${store}/102/m.json`]: '{"version":1}',
  [`${store}/102/tools/0a1b.json`]: '{"stdout":""}',
};

/** A fetch answering the recorded responses by URL, and 404 for anything else. */
export function recordedFetch(responses: Record<string, unknown> = recorded) {
  const calls: { url: string; headers: Record<string, string> }[] = [];
  const fetch = async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, headers: (init?.headers ?? {}) as Record<string, string> });
    if (!(url in responses)) return new Response('not found', { status: 404 });
    const body = responses[url];
    return typeof body === 'string' ? new Response(body) : Response.json(body);
  };
  return { fetch: fetch as typeof globalThis.fetch, calls };
}
