import type { AgentKind, AgentTask, TaskGuidance } from '@tolva/plugin';
import type { Agent } from './agent.ts';

/** Guidance for every task in one repository: its base branch's files and the owner's. */
export interface AgentGuidance {
  /** `.tolva/knowledge.md` on the base branch. */
  knowledge?: string | undefined;
  /** `.tolva/prompts/<kind>.md` on the base branch, by kind. */
  kinds?: Partial<Record<AgentKind, string>> | undefined;
  /** The owner config's `agents.guidance`. */
  owner?: string | undefined;
}

/** An agent picked for a repository, carrying that repository's and its owner's guidance. */
export interface GuidedAgent extends Agent {
  guidance?: AgentGuidance | undefined;
}

/** The agent with the guidance its tasks get; an agent without any is returned as it is. */
export function guidedAgent(agent: Agent, guidance: AgentGuidance): GuidedAgent {
  const empty =
    !guidance.knowledge && !guidance.owner && Object.keys(guidance.kinds ?? {}).length === 0;
  return empty ? agent : { ...agent, guidance };
}

/** The task with the repository's and owner's guidance for its kind; guidance it has already wins. */
export function withGuidance<T extends AgentTask>(task: T, guidance: AgentGuidance = {}): T {
  const added: TaskGuidance = {
    ...optional('repository', repositoryGuidance(task.kind, guidance)),
    ...optional('owner', guidance.owner),
  };
  const merged = { ...added, ...task.guidance };
  return Object.keys(merged).length === 0 ? task : { ...task, guidance: merged };
}

function repositoryGuidance(kind: AgentKind, { knowledge, kinds }: AgentGuidance) {
  const forKind = kinds?.[kind];
  const sections = [
    ...(knowledge ? [`Repository knowledge (.tolva/knowledge.md):\n${knowledge}`] : []),
    ...(forKind ? [`For ${kind} tasks (.tolva/prompts/${kind}.md):\n${forKind}`] : []),
  ];
  return sections.length === 0 ? undefined : sections.join('\n\n');
}

function optional<K extends keyof TaskGuidance>(key: K, value: string | undefined) {
  return value?.trim() ? { [key]: value } : {};
}
