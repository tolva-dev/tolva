import type { ThreadKind } from '@tolva/forge';
import type { Request } from './client.ts';
import { labelsOf, withLabels } from './labels.ts';
import { literal, missing, query } from './pages.ts';
import type { Subjects } from './subjects.ts';

/** Labels on pull requests and issues, kept in their description (see `labels.ts`). */
export function labelEdits(request: Request, subjects: Subjects) {
  const edit = async (
    number: number,
    change: (labels: string[]) => string[],
    named?: ThreadKind,
  ) => {
    const kind = await subjects.kindOf(number, named);
    const path = `/${kind}/${number}`;
    const subject = await request<Described>('GET', path);
    const text = textOf(subject);
    const labels = withLabels(text, change(labelsOf(text)));
    await request(
      'PUT',
      path,
      kind === 'issues' ? { content: { raw: labels } } : prFields(subject, labels),
    );
  };
  return {
    addLabels: (number: number, names: string[], named?: ThreadKind) =>
      edit(number, (labels) => [...labels, ...names], named),
    removeLabel: (number: number, name: string, named?: ThreadKind) =>
      edit(number, (labels) => labels.filter((label) => label !== name), named),
  };
}

/** Writes a pull request's description, keeping the labels it carries. */
export async function updateDescription(request: Request, number: number, body: string) {
  const pr = await request<Described>('GET', `/pullrequests/${number}`);
  await request(
    'PUT',
    `/pullrequests/${number}`,
    prFields(pr, withLabels(body, labelsOf(pr.description))),
  );
}

/** The open issue, else the open pull request, carrying the label. */
export async function labeledOpen(request: Request, label: string, openStates: string[]) {
  const states = openStates.map((state) => `state=${literal(state)}`).join(' OR ');
  const issues = await request<Listing>(
    'GET',
    `/issues?${query(`content.raw ~ ${literal(label)} AND (${states})`)}&pagelen=50`,
  ).catch((error: unknown) => (missing(error) ? { values: [] } : Promise.reject(error)));
  const pulls = await request<Listing>(
    'GET',
    `/pullrequests?${query(`state="OPEN" AND description ~ ${literal(label)}`)}&pagelen=50`,
  );
  const carrying = (each: Described) => labelsOf(textOf(each)).includes(label);
  return (issues.values.find(carrying) ?? pulls.values.find(carrying))?.id;
}

interface Described {
  id: number;
  title?: string;
  description?: string | null;
  content?: { raw: string | null } | null;
}

interface Listing {
  values: Described[];
}

function textOf(subject: Described): string {
  return subject.content?.raw ?? subject.description ?? '';
}

/** Bitbucket takes a pull request's title with every update of it. */
function prFields(pr: Described, description: string) {
  return { title: pr.title, description };
}
