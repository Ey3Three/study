// Local storage in IndexedDB: the review log plus a few settings.
import { openDB, type IDBPDatabase } from 'idb';
import type { ReviewEvent } from '../core/types';

export interface Settings {
  sound: boolean;
  newPerDay: number;
  /** GitHub token for Gist sync. Stays on this device; never exported. */
  gistToken?: string;
  gistId?: string;
  lastSync?: number;
}

export const DEFAULT_SETTINGS: Settings = { sound: false, newPerDay: 10 };

let dbPromise: Promise<IDBPDatabase> | null = null;

function db() {
  dbPromise ??= openDB('study', 1, {
    upgrade(d) {
      d.createObjectStore('events', { keyPath: 'id' });
      d.createObjectStore('kv');
    },
  });
  return dbPromise;
}

export async function loadEvents(): Promise<ReviewEvent[]> {
  return (await db()).getAll('events');
}

/** Adds events; ones already stored (same id) are left as they are. */
export async function addEvents(events: ReviewEvent[]): Promise<void> {
  const tx = (await db()).transaction('events', 'readwrite');
  await Promise.all([...events.map((e) => tx.store.put(e)), tx.done]);
}

export async function clearEvents(): Promise<void> {
  await (await db()).clear('events');
}

export async function loadSettings(): Promise<Settings> {
  const saved = (await (await db()).get('kv', 'settings')) as Partial<Settings> | undefined;
  return { ...DEFAULT_SETTINGS, ...saved };
}

export async function saveSettings(settings: Settings): Promise<void> {
  await (await db()).put('kv', settings, 'settings');
}
