import type { IssueComment, ThreadKind } from '@tolva/forge';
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
  const list = async (number: number, named?: ThreadKind) => {
    const path = `${await subjects.pathOf(number, named)}/comments?sort=created_on&pagelen=100`;
    const found = await paged<CommentResponse>(request, path, 500);
    return found.filter((each) => !each.deleted && each.content.raw);
  };
  const urlOf = (kind: Kind, number: number, comment: CommentResponse) =>
    comment.links?.html?.href ??
    `${repositoryWeb}/${webPath(kind)}/${number}#comment-${comment.id}`;
  const post = async (number: number, body: string, named?: ThreadKind) => {
    const kind = await subjects.kindOf(number, named);
    const comment = await request<CommentResponse>('POST', `/${kind}/${number}/comments`, {
      content: { raw: body },
    });
    return urlOf(kind, number, comment);
  };
  return {
    comment: post,
    comments: async (number: number, named?: ThreadKind) => (await list(number, named)).map(bodyOf),
    issueComments: async (number: number, named?: ThreadKind): Promise<IssueComment[]> =>
      (await list(number, named)).map((each) => ({
        author: each.user?.nickname ?? '',
        body: bodyOf(each),
        createdAt: iso(each.created_on),
      })),
    upsertComment: async (number: number, marker: string, body: string, named?: ThreadKind) => {
      const existing = (await list(number, named)).find((each) => bodyOf(each).includes(marker));
      const content = `${marker}\n${body}`;
      if (!existing) return post(number, content, named);
      const kind = await subjects.kindOf(number, named);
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
