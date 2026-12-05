import type { ChangeTrigger, WebhookEvent, WebhookRequest } from '@tolva/forge';
import { parseRemote } from './remote.ts';

/** The fields of GitLab's hook payloads tolva reads; every hook names its project. */
interface Hook {
  object_kind?: string;
  ref?: string;
  after?: string;
  project?: { web_url?: string; default_branch?: string };
  object_attributes?: {
    iid?: number;
    action?: string;
    oldrev?: string;
    note?: string;
    created_at?: string;
    status?: string;
  };
  merge_request?: { iid?: number } | null;
  issue?: { iid?: number } | null;
}

type Reader = (hook: Hook) => ChangeTrigger[];

const finished = ['success', 'failed', 'canceled', 'skipped'];

const readers: Record<string, Reader> = {
  merge_request: ({ object_attributes: mr = {} }) =>
    mr.iid === undefined ? [] : [{ kind: 'pull-updated', number: mr.iid, head: headMoved(mr) }],
  note: ({ object_attributes: note = {}, merge_request, issue }) => {
    const number = merge_request?.iid ?? issue?.iid;
    if (number === undefined || note.note === undefined) return [];
    return [{ kind: 'comment', number, body: note.note, at: isoOf(note.created_at) }];
  },
  pipeline: ({ object_attributes: pipeline = {}, merge_request }) =>
    merge_request?.iid !== undefined && finished.includes(pipeline.status ?? '')
      ? [{ kind: 'checks-completed', number: merge_request.iid }]
      : [],
  push: ({ ref, after, project }) =>
    project?.default_branch && ref === `refs/heads/${project.default_branch}` && live(after)
      ? [{ kind: 'base-moved', sha: after }]
      : [],
};

/** The project a hook is about and what it says changed; undefined for a hook tolva ignores. */
export function eventOf(
  request: WebhookRequest,
  hosts: readonly string[],
): WebhookEvent | undefined {
  const hook = parsed(request.body);
  const read = readers[hook?.object_kind ?? ''];
  const repo = hook?.project?.web_url && parseRemote(hook.project.web_url, hosts);
  const triggers = hook && read ? read(hook) : [];
  return repo && triggers.length > 0 ? { repo, triggers } : undefined;
}

function headMoved({ action, oldrev }: NonNullable<Hook['object_attributes']>): boolean {
  return action === 'open' || action === 'reopen' || Boolean(oldrev);
}

/** A pushed branch head, not the zero SHA of a deleted branch. */
function live(sha: string | undefined): sha is string {
  return sha !== undefined && !/^0+$/.test(sha);
}

/** GitLab writes `2026-12-01 10:00:00 UTC` in some hooks and ISO 8601 in others. */
function isoOf(at: string | undefined): string {
  const time = Date.parse((at ?? '').replace(/ UTC$/, 'Z').replace(' ', 'T'));
  return Number.isNaN(time) ? new Date().toISOString() : new Date(time).toISOString();
}

function parsed(body: string): Hook | undefined {
  try {
    const value: unknown = JSON.parse(body);
    return typeof value === 'object' && value !== null ? (value as Hook) : undefined;
  } catch {
    return undefined;
  }
}
