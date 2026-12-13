// The log: creating events and merging logs from devices or backups.
import type { CardType, Grade, LogEvent, MarkEvent, NoteEvent, ReviewEvent, UserCardEvent } from './types';

export function makeEvent(
  fields: { deckId: string; cardId: string; cardType: CardType; grade: Grade; mode: 'due' | 'practice'; text?: string },
  ts: number = Date.now(),
): ReviewEvent {
  const { text, ...rest } = fields;
  return { id: crypto.randomUUID(), ts, ...rest, ...(text ? { text } : {}) };
}

export function makeNote(fields: Omit<NoteEvent, 'id' | 'ts' | 'kind'>, ts: number = Date.now()): NoteEvent {
  return { id: crypto.randomUUID(), ts, kind: 'note', ...fields };
}

export function makeUserCard(fields: Omit<UserCardEvent, 'id' | 'ts' | 'kind'>, ts: number = Date.now()): UserCardEvent {
  return { id: crypto.randomUUID(), ts, kind: 'usercard', ...fields };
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
const MARKS = new Set(['studied', 'retired', 'suspended', 'weekly', 'focus', 'step']);
const NOTES = new Set(['dump', 'hook', 'why', 'close', 'commit', 'rank']);
const strings = (v: unknown) => v === undefined || (Array.isArray(v) && v.every((x) => typeof x === 'string'));

const isObj = (e: any) =>
  e != null &&
  typeof e === 'object' &&
  typeof e.id === 'string' &&
  e.id.length > 0 &&
  typeof e.ts === 'number' &&
  Number.isFinite(e.ts) &&
  e.ts > 0;

/** Keeps only well-formed events from an imported or synced file. */
export function sanitizeEvents(input: unknown): LogEvent[] {
  if (!Array.isArray(input)) return [];
  return input.filter((e: any): e is LogEvent => {
    if (!isObj(e)) return false;
    if (e.kind === 'usercard')
      return (
        typeof e.cardId === 'string' &&
        typeof e.front === 'string' &&
        typeof e.back === 'string' &&
        strings(e.from) &&
        (e.removed === undefined || typeof e.removed === 'boolean')
      );
    if (typeof e.deckId !== 'string') return false;
    if (e.kind === 'mark') return MARKS.has(e.mark) && typeof e.on === 'boolean' && typeof e.target === 'string';
    if (e.kind === 'note')
      return (
        NOTES.has(e.note) &&
        (e.depth === undefined || e.depth === 'integrated' || e.depth === 'isolated') &&
        typeof e.target === 'string' &&
        typeof e.text === 'string' &&
        strings(e.covered) &&
        (e.of === undefined || (typeof e.of === 'number' && Number.isFinite(e.of) && e.of >= 0))
      );
    if (e.kind !== undefined) return false;
    return (
      (e.text === undefined || typeof e.text === 'string') &&
      typeof e.cardId === 'string' &&
      typeof e.cardType === 'string' &&
      GRADES.has(e.grade) &&
      (e.mode === 'due' || e.mode === 'practice')
    );
  });
}
