import { randomUUID } from 'node:crypto';
import { agentKinds, type AgentKind, type AgentTask } from '@tolva/plugin';

export interface TaskFields {
  goal: string;
  instructions: string;
  context: Pick<AgentTask['context'], 'repository' | 'head' | 'base'> &
    Partial<Pick<AgentTask['context'], 'files' | 'attachments'>>;
  constraints?: string[];
  /** Directories outside the worktree the agent may read. */
  readDirs?: string[];
  budget?: AgentTask['budget'];
  rounds?: number;
  session?: string;
  /** Guidance appended after the instructions, such as the work type's from its recipe. */
  guidance?: AgentTask['guidance'];
}

export const defaultTaskRounds = 2;

/** A task of a kind, its mode taken from the kind and every list defaulting to empty. */
export function buildTask<K extends AgentKind>(
  kind: K,
  fields: TaskFields,
  id: string = randomUUID(),
): AgentTask & { kind: K } {
  const { context, constraints = [], budget = {}, rounds = defaultTaskRounds } = fields;
  const { session, guidance, readDirs = [] } = fields;
  return {
    schema: 'tolva.agent-task/v1',
    id,
    kind,
    mode: agentKinds[kind].mode,
    goal: fields.goal,
    instructions: fields.instructions,
    context: { files: [], attachments: [], ...context },
    constraints,
    ...(readDirs.length > 0 && { readDirs }),
    budget,
    rounds,
    ...(session && { session }),
    ...(guidance && { guidance }),
  };
}
