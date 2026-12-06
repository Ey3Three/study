// The log: creating events and merging logs from devices or backups.
import type { CardType, Grade, LogEvent, MarkEvent, ReviewEvent } from './types';

export function makeEvent(
  fields: { deckId: string; cardId: string; cardType: CardType; grade: Grade; mode: 'due' | 'practice' },
  ts: number = Date.now(),
): ReviewEvent {
  return { id: crypto.randomUUID(), ts, ...fields };
}

export function makeMark(
  fields: { mark: MarkEvent['mark']; on: boolean; deckId: string; target: string },
  ts: number = Date.now(),
): MarkEvent {
  return { id: crypto.randomUUID(), ts, kind: 'mark', ...fields };
}

/** Oldest first; ties broken by id so every device replays in the same order. */
export function sortEvents<T extends LogEvent>(events: T[]): T[] {
  return [...events].sort((a, b) => a.ts - b.ts || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** Union of logs by event id. Merging the same log twice changes nothing. */
export function mergeEvents<T extends LogEvent>(...logs: T[][]): T[] {
  const byId = new Map<string, T>();
  for (const log of logs) for (const e of log) if (!byId.has(e.id)) byId.set(e.id, e);
  return sortEvents([...byId.values()]);
}

const GRADES = new Set([1, 2, 3, 4]);
const MARKS = new Set(['studied', 'retired', 'suspended']);

const isObj = (e: any) => e != null && typeof e === 'object' && typeof e.id === 'string' && typeof e.ts === 'number' && typeof e.deckId === 'string';

/** Keeps only well-formed events from an imported or synced file. */
export function sanitizeEvents(input: unknown): LogEvent[] {
  if (!Array.isArray(input)) return [];
  return input.filter((e: any): e is LogEvent => {
    if (!isObj(e)) return false;
    if (e.kind === 'mark') return MARKS.has(e.mark) && typeof e.on === 'boolean' && typeof e.target === 'string';
    return (
      typeof e.cardId === 'string' &&
      typeof e.cardType === 'string' &&
      GRADES.has(e.grade) &&
      (e.mode === 'due' || e.mode === 'practice')
    );
  });
}
