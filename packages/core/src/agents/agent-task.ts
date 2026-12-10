import { agentKindNames, agentKinds } from '@tolva/plugin';
import { z } from 'zod';

/** What tolva asks a runner for; its mode has to be the one its kind allows. */
export const agentTask = z
  .object({
    schema: z.literal('tolva.agent-task/v1'),
    id: z.string().min(1),
    kind: z.enum(agentKindNames),
    mode: z.enum(['judgment', 'edit']),
    goal: z.string(),
    instructions: z.string(),
    context: z.object({
      repository: z.string(),
      head: z.string(),
      base: z.string().optional(),
      files: z.array(z.object({ path: z.string(), why: z.string() })),
      attachments: z.array(z.object({ name: z.string(), text: z.string() })),
    }),
    constraints: z.array(z.string()),
    readDirs: z.array(z.string()).optional(),
    budget: z.object({
      timeoutMs: z.int().positive().optional(),
      maxCostUsd: z.number().positive().optional(),
    }),
    rounds: z.int().positive(),
    session: z.string().optional(),
    guidance: z
      .object({
        workType: z.string().optional(),
        repository: z.string().optional(),
        owner: z.string().optional(),
      })
      .optional(),
  })
  .refine((task) => agentKinds[task.kind].mode === task.mode, {
    message: 'mode does not match the kind',
    path: ['mode'],
  });
