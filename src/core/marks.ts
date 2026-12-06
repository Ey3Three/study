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
  /** `deckId/cardId` → when you last handled the card in a weekly review. */
  weeklyAt: Map<string, number>;
}

export const NO_MARKS: Marks = { studied: new Set(), retired: new Set(), suspended: new Set(), weeklyAt: new Map() };

/** The latest mark for the same thing wins, so every mark can be undone. */
export function computeMarks(events: LogEvent[]): Marks {
  const marks: Marks = { studied: new Set(), retired: new Set(), suspended: new Set(), weeklyAt: new Map() };
  for (const e of sortEvents(events.filter(isMark))) {
    const key = `${e.deckId}/${e.target}`;
    if (e.mark === 'weekly') {
      if (e.on) marks.weeklyAt.set(key, e.ts);
      else marks.weeklyAt.delete(key);
      continue;
    }
    const set = marks[e.mark];
    if (e.on) set.add(key);
    else set.delete(key);
  }
  return marks;
}
