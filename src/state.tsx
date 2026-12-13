// App state: the review log and settings, plus everything derived from them.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { computeBadges, type Badge } from './core/badges';
import { makeEvent, makeMark, makeNote, makeUserCard, mergeEvents } from './core/log';
import { computeNotes, mineDeck, type Notes } from './core/notes';
import { weeklyReview, type WeeklyReview } from './core/weekly';
import { computeMarks, type Marks } from './core/marks';
import { conceptInfo, type ConceptInfo } from './core/mastery';
import { buildQueue, forecast, type Queue, type QueueItem } from './core/queue';
import { dayKey } from './core/dates';
import { countedDays, dayRecord, dueReviewsToday, dumpsByDay, missedToday, PLAN, recallCandidates, reviewsDone, stepKey, weekScore, type DayRecord, type RecallPick, type WeekScore } from './core/plan';
import { replay, type ReplayResult } from './core/replay';
import { computeStats, type Stats } from './core/stats';
import { cardTypeOf, type Deck, type Grade, type LogEvent, type MarkEvent, type NoteEvent, type UserCardEvent } from './core/types';
import { loadDecks } from './decks';
import * as db from './store/db';
import { syncWithGist, type SyncResult } from './store/gistSync';

interface AppState {
  ready: boolean;
  initError: string | null;
  events: LogEvent[];
  settings: db.Settings;
  replayed: ReplayResult;
  stats: Stats;
  queue: Queue;
  /** Your decks, plus "Your cards" once you've written one. */
  decks: Deck[];
  marks: Marks;
  notes: Notes;
  weekly: WeeklyReview;
  /** Mastery per concept, for each deck. */
  concepts: { deck: Deck; info: ConceptInfo[] }[];
  badges: Badge[];
  /** Reviews already scheduled for each of the next 7 days, today first. */
  next7: number[];
  /** Today's daily plan. */
  plan: {
    today: DayRecord;
    recall: RecallPick[];
    missed: ReturnType<typeof missedToday>;
    /** Due reviews still waiting, and scheduled reviews done today. */
    dueLeft: number;
    dueDone: number;
    week: WeekScore;
  };
  /** The record for any day, for the calendar. */
  dayOf: (day: string) => DayRecord;
  /** Saves an answer and returns the XP it earned. */
  record: (item: QueueItem, grade: Grade, mode: 'due' | 'practice', text?: string) => Promise<number>;
  /** Saves a brain dump or a hook. */
  addNote: (fields: Omit<NoteEvent, 'id' | 'ts' | 'kind'>) => Promise<void>;
  /** Saves (or removes) a card you wrote. */
  saveUserCard: (fields: Omit<UserCardEvent, 'id' | 'ts' | 'kind'>) => Promise<void>;
  /** Sets or clears a mark: a concept studied or retired, a card suspended. */
  mark: (fields: Omit<MarkEvent, 'id' | 'ts' | 'kind'>) => Promise<void>;
  importEvents: (events: LogEvent[]) => Promise<number>;
  updateSettings: (patch: Partial<db.Settings>) => Promise<void>;
  sync: () => Promise<SyncResult>;
  /** Refreshes the clock so cards that came due since the app opened show up. */
  tick: () => void;
}

const Ctx = createContext<AppState | null>(null);

/** Shortest wait between automatic syncs. */
const AUTO_SYNC_GAP = 5 * 60 * 1000;

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);
  const [baseDecks, setBaseDecks] = useState<Deck[]>([]);
  const [events, setEvents] = useState<LogEvent[]>([]);
  const [settings, setSettings] = useState<db.Settings>(db.DEFAULT_SETTINGS);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const [now, setNow] = useState(Date.now());
  // Latest log, readable inside callbacks without waiting for a re-render.
  const eventsRef = useRef<LogEvent[]>([]);
  const commit = (next: LogEvent[]) => {
    eventsRef.current = next;
    setEvents(next);
  };

  useEffect(() => {
    let cancelled = false;
    const decksPromise = loadDecks()
      .then((loaded) => {
        if (!cancelled) setBaseDecks(loaded);
      })
      .catch((err) => {
        console.error('Could not load decks', err);
        if (!cancelled) {
          setInitError((prev) => prev ?? 'Could not load study decks. Try reloading the page.');
        }
      });
    const storagePromise = Promise.all([db.loadEvents(), db.loadSettings()])
      .then(([e, s]) => {
        if (cancelled) return;
        commit(mergeEvents(e));
        setSettings(s);
      })
      .catch((err) => {
        console.error('Could not open saved progress', err);
        if (!cancelled) {
          setInitError((prev) => prev ?? 'Could not open saved progress in this browser. Changes may not be saved; check storage permissions or private browsing mode.');
        }
      });
    Promise.all([decksPromise, storagePromise]).finally(() => {
      if (!cancelled) setReady(true);
    });
    const refresh = () => document.visibilityState === 'visible' && setNow(Date.now());
    document.addEventListener('visibilitychange', refresh);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  const replayed = useMemo(() => replay(events), [events]);
  const marks = useMemo(() => computeMarks(events), [events]);
  const notes = useMemo(() => computeNotes(events), [events]);
  const dumpsIndex = useMemo(() => dumpsByDay(notes), [notes]);
  const cardsByDay = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of replayed.scored) {
      const d = dayKey(s.event.ts);
      map.set(d, (map.get(d) ?? 0) + 1);
    }
    return map;
  }, [replayed]);
  const stats = useMemo(
    () => computeStats(replayed.scored, now, countedDays(notes, marks, cardsByDay, now)),
    [replayed, now, notes, marks, cardsByDay],
  );
  const decks = useMemo(
    () => (notes.userCards.length ? [...baseDecks, mineDeck(notes.userCards)] : baseDecks),
    [baseDecks, notes],
  );
  const queue = useMemo(
    () => buildQueue(decks, replayed.progress, replayed.scored, now, settings.newPerDay, marks),
    [decks, replayed, now, settings.newPerDay, marks],
  );
  const concepts = useMemo(
    () => decks.map((deck) => ({ deck, info: conceptInfo(deck, replayed.progress, marks, notes) })),
    [decks, replayed, marks, notes],
  );
  const badges = useMemo(() => computeBadges(stats, concepts, notes.userCards.length), [stats, concepts, notes]);
  const next7 = useMemo(() => forecast(decks, replayed.progress, marks, now), [decks, replayed, marks, now]);
  const weekly = useMemo(
    () => weeklyReview(decks, replayed.scored, marks, concepts, now),
    [decks, replayed, marks, concepts, now],
  );

  const plan = useMemo(() => {
    const dueLeft = queue.due.length;
    return {
      today: dayRecord(dayKey(now), notes, marks, cardsByDay, dumpsIndex),
      recall: recallCandidates(concepts, marks, notes, now),
      missed: missedToday(concepts, notes, now),
      dueLeft,
      dueDone: dueReviewsToday(replayed.scored, now),
      week: weekScore(concepts, notes, marks, cardsByDay, now),
    };
  }, [queue, notes, marks, cardsByDay, dumpsIndex, concepts, replayed, now]);
  const dayOf = useCallback((day: string) => dayRecord(day, notes, marks, cardsByDay, dumpsIndex), [notes, marks, cardsByDay, dumpsIndex]);

  const record = useCallback(async (item: QueueItem, grade: Grade, mode: 'due' | 'practice', text?: string) => {
    const event = makeEvent({ deckId: item.deck.id, cardId: item.card.id, cardType: cardTypeOf(item.card), grade, mode, text });
    await db.addEvents([event]);
    const next = mergeEvents(eventsRef.current, [event]);
    commit(next);
    setNow(Date.now());
    return replay(next).scored.find((s) => s.event.id === event.id)?.xp ?? 0;
  }, []);

  const append = useCallback(async (event: LogEvent) => {
    await db.addEvents([event]);
    commit(mergeEvents(eventsRef.current, [event]));
    setNow(Date.now());
  }, []);
  const mark = useCallback((fields: Omit<MarkEvent, 'id' | 'ts' | 'kind'>) => append(makeMark(fields)), [append]);
  const addNote = useCallback((fields: Omit<NoteEvent, 'id' | 'ts' | 'kind'>) => append(makeNote(fields)), [append]);
  const saveUserCard = useCallback(
    (fields: Omit<UserCardEvent, 'id' | 'ts' | 'kind'>) => append(makeUserCard(fields)),
    [append],
  );

  // When today's reviews are done, log it, so the day's record survives tomorrow (and syncs).
  const today = dayKey(now);
  const logging = useRef('');
  useEffect(() => {
    if (!ready || plan.today.reviews || logging.current === today) return;
    if (!reviewsDone(plan.dueLeft, plan.dueDone)) return;
    logging.current = today;
    mark({ mark: 'step', on: true, deckId: PLAN, target: stepKey(today, 'reviews') });
  }, [ready, plan, today, mark]);

  const importEvents = useCallback(async (incoming: LogEvent[]) => {
    await db.addEvents(incoming);
    const all = mergeEvents(await db.loadEvents());
    const added = all.length - eventsRef.current.length;
    commit(all);
    return added;
  }, []);

  const updateSettings = useCallback(async (patch: Partial<db.Settings>) => {
    const next = { ...settingsRef.current, ...patch };
    settingsRef.current = next;
    setSettings(next);
    await db.saveSettings(next);
  }, []);

  const syncInFlight = useRef<Promise<SyncResult> | null>(null);
  const sync = useCallback(() => {
    if (syncInFlight.current) return syncInFlight.current;
    const run = (async () => {
      const { gistToken, gistId } = settingsRef.current;
      if (!gistToken) throw new Error('Add a GitHub token first.');
      const result = await syncWithGist(gistToken, gistId, eventsRef.current);
      await db.addEvents(result.events);
      // Keep anything answered while the sync was running.
      commit(mergeEvents(eventsRef.current, result.events));
      // Don't write gistId/lastSync back if the token was removed or replaced mid-flight.
      if (settingsRef.current.gistToken === gistToken) {
        await updateSettings({ gistId: result.gistId, lastSync: Date.now() });
      }
      return result;
    })();
    syncInFlight.current = run;
    run.finally(() => {
      if (syncInFlight.current === run) syncInFlight.current = null;
    });
    return run;
  }, [updateSettings]);

  // With a token saved, sync on its own when the app opens or comes back to the screen, at most every few minutes.
  const syncRef = useRef(sync);
  syncRef.current = sync;
  const autoSyncing = useRef(false);
  useEffect(() => {
    if (!ready) return;
    const run = () => {
      const s = settingsRef.current;
      if (!s.gistToken || autoSyncing.current || document.visibilityState !== 'visible') return;
      if (s.lastSync && Date.now() - s.lastSync < AUTO_SYNC_GAP) return;
      autoSyncing.current = true;
      syncRef.current()
        .catch((err) => console.warn('Auto sync failed; Sync now in Settings shows why', err))
        .finally(() => { autoSyncing.current = false; });
    };
    run();
    document.addEventListener('visibilitychange', run);
    return () => document.removeEventListener('visibilitychange', run);
  }, [ready]);

  const tick = useCallback(() => setNow(Date.now()), []);

  const value = useMemo<AppState>(
    () => ({
      ready, initError, events, settings, replayed, stats, queue, decks, marks, notes, weekly, concepts, badges, next7, plan, dayOf,
      record, mark, addNote, saveUserCard, importEvents, updateSettings, sync, tick,
    }),
    [
      ready, initError, events, settings, replayed, stats, queue, decks, marks, notes, weekly, concepts, badges, next7, plan, dayOf,
      record, mark, addNote, saveUserCard, importEvents, updateSettings, sync, tick,
    ],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
