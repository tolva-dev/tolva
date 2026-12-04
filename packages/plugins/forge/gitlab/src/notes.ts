import type { IssueComment } from '@tolva/forge';
import type { Request } from './client.ts';
import type { Kind, Subjects } from './subjects.ts';

interface NoteResponse {
  id: number;
  body: string;
  system: boolean;
  author: { username: string } | null;
  created_at: string;
}

/** Notes on issues and merge requests, people's only: GitLab's own system notes are left out. */
export function notes(request: Request, subjects: Subjects, projectWeb: string) {
  const list = async (number: number) => {
    const path = `${await subjects.pathOf(number)}/notes?sort=asc&order_by=created_at&per_page=100`;
    return (await request<NoteResponse[]>('GET', path)).filter((note) => !note.system);
  };
  const urlOf = (kind: Kind, number: number, id: number) =>
    `${projectWeb}/-/${kind}/${number}#note_${id}`;
  const post = async (number: number, body: string) => {
    const kind = await subjects.kindOf(number);
    const note = await request<NoteResponse>('POST', `/${kind}/${number}/notes`, { body });
    return urlOf(kind, number, note.id);
  };
  return {
    comment: post,
    comments: async (number: number) => (await list(number)).map((note) => note.body),
    issueComments: async (number: number): Promise<IssueComment[]> =>
      (await list(number)).map((note) => ({
        author: note.author?.username ?? '',
        body: note.body,
        createdAt: note.created_at,
      })),
    upsertComment: async (number: number, marker: string, body: string) => {
      const existing = (await list(number)).find((note) => note.body.includes(marker));
      const content = `${marker}\n${body}`;
      if (!existing) return post(number, content);
      const kind = await subjects.kindOf(number);
      await request('PUT', `/${kind}/${number}/notes/${existing.id}`, { body: content });
      return urlOf(kind, number, existing.id);
    },
  };
}
