// Your marks (concepts studied or retired, cards suspended), replayed from the log.
import { sortEvents } from './log';
import { isMark, type LogEvent } from './types';

export interface Marks {
  /** `deckId/conceptId` you've marked studied: their new cards are unlocked. */
  studied: Set<string>;
  /** `deckId/conceptId` you've marked retired: it showed up in class unplanned. */
  retired: Set<string>;
  /** `deckId/cardId` you've suspended: out of reviews until you bring them back. */
  suspended: Set<string>;
}

export const NO_MARKS: Marks = { studied: new Set(), retired: new Set(), suspended: new Set() };

/** The latest mark for the same thing wins, so every mark can be undone. */
export function computeMarks(events: LogEvent[]): Marks {
  const marks: Marks = { studied: new Set(), retired: new Set(), suspended: new Set() };
  for (const e of sortEvents(events.filter(isMark))) {
    const set = marks[e.mark];
    const key = `${e.deckId}/${e.target}`;
    if (e.on) set.add(key);
    else set.delete(key);
  }
  return marks;
}
