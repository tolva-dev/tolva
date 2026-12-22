import { reviseBlockedMarker, reviseMarker, reviseUpdateMarker } from '@tolva/core';

/** What Revise already did on a head, read from the markers of its comments. */
export interface HeadMarks {
  /** Revise already tried this head on this base (or asked a bot to rebase it). */
  revisedThisHead: boolean;
  /** The agent was blocked on this head and base; a person, or a new base, has to come first. */
  blockedThisHead: boolean;
  /** Revise already brought this base into this head. */
  updatedThisHead: boolean;
}

/**
 * Pure: the marks on a head, keyed by the base too when one is given, so a base that moved lets
 * Revise try again. A bot's rebase request is keyed by the head alone.
 */
export function headMarks(texts: readonly string[], head: string, base?: string): HeadMarks {
  const marked = (marker: string) => texts.some((text) => text.includes(marker));
  return {
    revisedThisHead: marked(reviseMarker(head, base)),
    blockedThisHead: marked(reviseBlockedMarker(head, base)),
    updatedThisHead: marked(reviseUpdateMarker(head, base)),
  };
}
