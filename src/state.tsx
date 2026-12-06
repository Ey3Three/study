// App state: the review log and settings, plus everything derived from them.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { computeBadges, type Badge } from './core/badges';
import { makeEvent, makeMark, mergeEvents } from './core/log';
import { computeMarks, type Marks } from './core/marks';
import { conceptInfo, type ConceptInfo } from './core/mastery';
import { buildQueue, forecast, type Queue, type QueueItem } from './core/queue';
import { replay, type ReplayResult } from './core/replay';
import { computeStats, type Stats } from './core/stats';
import { cardTypeOf, type Deck, type Grade, type LogEvent, type MarkEvent } from './core/types';
import { DECKS } from './decks';
import * as db from './store/db';
import { syncWithGist, type SyncResult } from './store/gistSync';

interface AppState {
  ready: boolean;
  events: LogEvent[];
  settings: db.Settings;
  replayed: ReplayResult;
  stats: Stats;
  queue: Queue;
  marks: Marks;
  /** Mastery per concept, for each deck. */
  concepts: { deck: Deck; info: ConceptInfo[] }[];
  badges: Badge[];
  /** Reviews already scheduled for each of the next 7 days, today first. */
  next7: number[];
  /** Saves an answer and returns the XP it earned. */
  record: (item: QueueItem, grade: Grade, mode: 'due' | 'practice') => Promise<number>;
  /** Sets or clears a mark: a concept studied or retired, a card suspended. */
  mark: (fields: Omit<MarkEvent, 'id' | 'ts' | 'kind'>) => Promise<void>;
  importEvents: (events: LogEvent[]) => Promise<number>;
  updateSettings: (patch: Partial<db.Settings>) => Promise<void>;
  sync: () => Promise<SyncResult>;
  /** Refreshes the clock so cards that came due since the app opened show up. */
  tick: () => void;
}

const Ctx = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [events, setEvents] = useState<LogEvent[]>([]);
  const [settings, setSettings] = useState<db.Settings>(db.DEFAULT_SETTINGS);
  const [now, setNow] = useState(Date.now());
  // Latest log, readable inside callbacks without waiting for a re-render.
  const eventsRef = useRef<LogEvent[]>([]);
  const commit = (next: LogEvent[]) => {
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
  const marks = useMemo(() => computeMarks(events), [events]);
  const queue = useMemo(
    () => buildQueue(DECKS, replayed.progress, replayed.scored, now, settings.newPerDay, marks),
    [replayed, now, settings.newPerDay, marks],
  );
  const concepts = useMemo(
    () => DECKS.map((deck) => ({ deck, info: conceptInfo(deck, replayed.progress, marks) })),
    [replayed, marks],
  );
  const badges = useMemo(() => computeBadges(stats, concepts), [stats, concepts]);
  const next7 = useMemo(() => forecast(DECKS, replayed.progress, marks, now), [replayed, marks, now]);

  const record = useCallback(async (item: QueueItem, grade: Grade, mode: 'due' | 'practice') => {
    const event = makeEvent({ deckId: item.deck.id, cardId: item.card.id, cardType: cardTypeOf(item.card), grade, mode });
    await db.addEvents([event]);
    const next = mergeEvents(eventsRef.current, [event]);
    commit(next);
    setNow(Date.now());
    return replay(next).scored.find((s) => s.event.id === event.id)?.xp ?? 0;
  }, []);

  const mark = useCallback(async (fields: Omit<MarkEvent, 'id' | 'ts' | 'kind'>) => {
    const event = makeMark(fields);
    await db.addEvents([event]);
    commit(mergeEvents(eventsRef.current, [event]));
    setNow(Date.now());
  }, []);

  const importEvents = useCallback(async (incoming: LogEvent[]) => {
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
    ready, events, settings, replayed, stats, queue, marks, concepts, badges, next7,
    record, mark, importEvents, updateSettings, sync,
    tick: () => setNow(Date.now()),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
