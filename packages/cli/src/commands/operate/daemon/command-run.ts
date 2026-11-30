import { redactArgs, repositorySubject } from '@tolva/core';
import { envelopeCommit, eventRecorder, type EventSink } from '../../../runtime/history/events.ts';

/** The `command/run` event of a command the daemon ran, under the run id its own events carry. */
export function recordCommand(sink: EventSink, event: Record<string, unknown>): void {
  const { repo, pull, command, args, code, envelope, run, durationMs } = event;
  eventRecorder(sink, typeof run === 'string' ? run : undefined).record({
    repo: String(repo),
    subject: typeof pull === 'number' ? { kind: 'pull', number: pull } : repositorySubject,
    version: envelopeCommit(envelope),
    kind: 'command/run',
    payload: {
      command: String(command),
      args: Array.isArray(args) ? redactArgs(args.map(String)) : [],
      code: Number(code),
      ...(typeof durationMs === 'number' && { durationMs }),
      envelope,
    },
  });
}
