// Local storage in IndexedDB: the review log plus a few settings.
import { openDB, type IDBPDatabase } from 'idb';
import type { LogEvent } from '../core/types';

export interface Settings {
  sound: boolean;
  newPerDay: number;
  /** Warn and hold back new cards when the coming week would pass this many reviews. 0 turns it off. */
  weeklyCap: number;
  /** On flip cards, type or say your answer before the answer is shown. */
  commitBeforeReveal: boolean;
  /** Studied concepts allowed to be settling at once before a new one asks first. 0 turns it off. */
  conceptCap: number;
  /** GitHub token for Gist sync. Stays on this device; never exported. */
  gistToken?: string;
  gistId?: string;
  lastSync?: number;
}

export const DEFAULT_SETTINGS: Settings = { sound: false, newPerDay: 10, weeklyCap: 150, commitBeforeReveal: true, conceptCap: 2 };

let dbPromise: Promise<IDBPDatabase> | null = null;

function db() {
  if (!dbPromise) {
    dbPromise = openDB('study', 1, {
      upgrade(d) {
        d.createObjectStore('events', { keyPath: 'id' });
        d.createObjectStore('kv');
      },
    }).catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

export async function loadEvents(): Promise<LogEvent[]> {
  return (await db()).getAll('events');
}

/** Adds events; ones already stored (same id) are left as they are. */
export async function addEvents(events: LogEvent[]): Promise<void> {
  if (events.length === 0) return;
  const tx = (await db()).transaction('events', 'readwrite');
  const seen = new Set<string>();
  for (const e of events) {
    if (seen.has(e.id)) continue;
    seen.add(e.id);
    if ((await tx.store.getKey(e.id)) === undefined) {
      await tx.store.add(e);
    }
  }
  await tx.done;
}

export async function clearEvents(): Promise<void> {
  await (await db()).clear('events');
}

export async function loadSettings(): Promise<Settings> {
  const saved = (await (await db()).get('kv', 'settings')) as Partial<Settings> | undefined;
  const merged = { ...DEFAULT_SETTINGS, ...saved };
  if (typeof merged.conceptCap !== 'number' || !Number.isFinite(merged.conceptCap)) {
    merged.conceptCap = DEFAULT_SETTINGS.conceptCap;
  }
  return merged;
}

export async function saveSettings(settings: Settings): Promise<void> {
  await (await db()).put('kv', settings, 'settings');
}
