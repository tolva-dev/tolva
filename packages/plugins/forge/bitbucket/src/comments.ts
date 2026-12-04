import type { IssueComment } from '@tolva/forge';
import type { Request } from './client.ts';
import { paged } from './pages.ts';
import { iso } from './pull-requests.ts';
import type { Kind, Subjects } from './subjects.ts';

export interface CommentResponse {
  id: number;
  content: { raw: string | null };
  user: { nickname?: string } | null;
  created_on: string;
  deleted?: boolean;
  inline?: { path: string; to: number | null; from: number | null; outdated?: boolean };
  resolution?: unknown;
  links?: { html?: { href: string } };
}

/** Comments on pull requests and issues; deleted ones and empty issue updates are left out. */
export function comments(request: Request, subjects: Subjects, repositoryWeb: string) {
  const list = async (number: number) => {
    const path = `${await subjects.pathOf(number)}/comments?sort=created_on&pagelen=100`;
    const found = await paged<CommentResponse>(request, path, 500);
    return found.filter((each) => !each.deleted && each.content.raw);
  };
  const urlOf = (kind: Kind, number: number, comment: CommentResponse) =>
    comment.links?.html?.href ??
    `${repositoryWeb}/${webPath(kind)}/${number}#comment-${comment.id}`;
  const post = async (number: number, body: string) => {
    const kind = await subjects.kindOf(number);
    const comment = await request<CommentResponse>('POST', `/${kind}/${number}/comments`, {
      content: { raw: body },
    });
    return urlOf(kind, number, comment);
  };
  return {
    comment: post,
    comments: async (number: number) => (await list(number)).map(bodyOf),
    issueComments: async (number: number): Promise<IssueComment[]> =>
      (await list(number)).map((each) => ({
        author: each.user?.nickname ?? '',
        body: bodyOf(each),
        createdAt: iso(each.created_on),
      })),
    upsertComment: async (number: number, marker: string, body: string) => {
      const existing = (await list(number)).find((each) => bodyOf(each).includes(marker));
      const content = `${marker}\n${body}`;
      if (!existing) return post(number, content);
      const kind = await subjects.kindOf(number);
      const path = `/${kind}/${number}/comments/${existing.id}`;
      return urlOf(kind, number, await request('PUT', path, { content: { raw: content } }));
    },
  };
}

export function bodyOf(comment: Pick<CommentResponse, 'content'>): string {
  return comment.content.raw ?? '';
}

function webPath(kind: Kind): string {
  return kind === 'pullrequests' ? 'pull-requests' : 'issues';
}
