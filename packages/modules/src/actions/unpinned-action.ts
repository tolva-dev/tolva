import { fingerprint, outputOf, replaceLine, type Rule, type Signal } from '@tolva/core';
import { workflows, type Workflow } from '../shared/github-workflows.ts';

const usesLine = /^\s*(?:-\s*)?uses:\s*['"]?([^'"\s#]+)/;
const commitSha = /^[0-9a-f]{40}$/;

export const unpinnedAction: Rule = {
  id: 'actions/unpinned-action',
  summary: 'Actions referenced by a tag or branch instead of a commit SHA',
  aspect: 'security',
  severity: 'medium',
  uses: [workflows.id],
  detect: (input) => outputOf(input, workflows).flatMap(unpinnedIn),
  fix: async (signal, { fs, resolveActionRef }) => {
    const { action, ref } = signal.value as { action: string; ref: string };
    const path = signal.location?.path;
    const line = signal.location?.startLine;
    if (!path || !line || !ref || !resolveActionRef) return [];
    const [text, sha] = await Promise.all([fs.read(path), resolveActionRef(action, ref)]);
    if (text === undefined || !sha) return [];
    const pinned = replaceLine(text, line, (current) =>
      current.replace(`${action}@${ref}`, `${action}@${sha}`).replace(/\s*$/, ` # ${ref}`),
    );
    return pinned === text ? [] : [{ path, content: pinned }];
  },
};

function unpinnedIn(workflow: Workflow): Signal[] {
  const seen = new Map<string, number>();
  return workflow.lines.flatMap((line, index) => {
    const reference = parseReference(line);
    if (!reference || commitSha.test(reference.ref)) return [];
    const occurrence = (seen.get(reference.action) ?? 0) + 1;
    seen.set(reference.action, occurrence);
    return [toSignal(workflow.path, index + 1, reference, occurrence)];
  });
}

function parseReference(line: string): { action: string; ref: string } | undefined {
  const spec = usesLine.exec(line)?.[1];
  if (!spec || spec.startsWith('./') || spec.startsWith('docker://')) return undefined;
  const [action, ref = ''] = spec.split('@');
  return action ? { action, ref } : undefined;
}

function toSignal(
  path: string,
  line: number,
  { action, ref }: { action: string; ref: string },
  n: number,
): Signal {
  return {
    rule: unpinnedAction.id,
    module: 'actions',
    severity: unpinnedAction.severity,
    target: { kind: 'action', id: action },
    location: { path, startLine: line },
    message: ref ? `${action} is pinned to "${ref}", not a commit SHA` : `${action} has no version`,
    value: { action, ref },
    fingerprint: fingerprint(unpinnedAction.id, path, action, String(n)),
    fixable: 'deterministic',
  };
}
