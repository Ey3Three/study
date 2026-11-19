// App state: the review log and settings, plus everything derived from them.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { makeEvent, mergeEvents } from './core/log';
import { buildQueue, type Queue, type QueueItem } from './core/queue';
import { replay, type ReplayResult } from './core/replay';
import { computeStats, type Stats } from './core/stats';
import { cardTypeOf, type Grade, type ReviewEvent } from './core/types';
import { DECKS } from './decks';
import * as db from './store/db';
import { syncWithGist, type SyncResult } from './store/gistSync';

interface AppState {
  ready: boolean;
  events: ReviewEvent[];
  settings: db.Settings;
  replayed: ReplayResult;
  stats: Stats;
  queue: Queue;
  /** Saves an answer and returns the XP it earned. */
  record: (item: QueueItem, grade: Grade, mode: 'due' | 'practice') => Promise<number>;
  importEvents: (events: ReviewEvent[]) => Promise<number>;
  updateSettings: (patch: Partial<db.Settings>) => Promise<void>;
  sync: () => Promise<SyncResult>;
  /** Refreshes the clock so cards that came due since the app opened show up. */
  tick: () => void;
}

const Ctx = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [events, setEvents] = useState<ReviewEvent[]>([]);
  const [settings, setSettings] = useState<db.Settings>(db.DEFAULT_SETTINGS);
  const [now, setNow] = useState(Date.now());
  // Latest log, readable inside callbacks without waiting for a re-render.
  const eventsRef = useRef<ReviewEvent[]>([]);
  const commit = (next: ReviewEvent[]) => {
    eventsRef.current = next;
    setEvents(next);
  };

  useEffect(() => {
    Promise.all([db.loadEvents(), db.loadSettings()]).then(([e, s]) => {
      commit(mergeEvents(e));
      setSettings(s);
      setReady(true);
    });
    const refresh = () => document.visibilityState === 'visible' && setNow(Date.now());
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, []);

  const replayed = useMemo(() => replay(events), [events]);
  const stats = useMemo(() => computeStats(replayed.scored, now), [replayed, now]);
  const queue = useMemo(
    () => buildQueue(DECKS, replayed.progress, replayed.scored, now, settings.newPerDay),
    [replayed, now, settings.newPerDay],
  );

  const record = useCallback(async (item: QueueItem, grade: Grade, mode: 'due' | 'practice') => {
    const event = makeEvent({ deckId: item.deck.id, cardId: item.card.id, cardType: cardTypeOf(item.card), grade, mode });
    await db.addEvents([event]);
    const next = mergeEvents(eventsRef.current, [event]);
    commit(next);
    setNow(Date.now());
    return replay(next).scored.find((s) => s.event.id === event.id)?.xp ?? 0;
  }, []);

  const importEvents = useCallback(async (incoming: ReviewEvent[]) => {
    await db.addEvents(incoming);
    const all = mergeEvents(await db.loadEvents());
    const added = all.length - eventsRef.current.length;
    commit(all);
    return added;
  }, []);

  const updateSettings = useCallback(async (patch: Partial<db.Settings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    await db.saveSettings(next);
  }, [settings]);

  const sync = useCallback(async () => {
    if (!settings.gistToken) throw new Error('Add a GitHub token first.');
    const result = await syncWithGist(settings.gistToken, settings.gistId, eventsRef.current);
    await db.addEvents(result.events);
    commit(result.events);
    await updateSettings({ gistId: result.gistId, lastSync: Date.now() });
    return result;
  }, [settings, updateSettings]);

  const value: AppState = {
    ready, events, settings, replayed, stats, queue,
    record, importEvents, updateSettings, sync,
    tick: () => setNow(Date.now()),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
