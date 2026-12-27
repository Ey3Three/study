// Today: the daily plan. Four steps, about 30 minutes: recall, patch the holes, reviews, close.
// The day counts toward your streak once recall and reviews are done.
import { useMemo, useState } from 'react';
import { SourceLink } from '../cards/shared';
import { addDays, dayKey, dayStart } from '../core/dates';
import { microDayMet, MICRO_CARDS, PLAN, REVIEW_CAP, stepKey, type RecallPick } from '../core/plan';
import { interleave, isHeavyWeek, shuffle, type QueueItem } from '../core/queue';
import { cardAnswer, cardPrompt, isBuilt, safeUrl } from '../core/types';
import { isWeeklyReviewDay } from '../core/weekly';
import { useApp } from '../state';
import { weakCards, DRILL_SIZE } from '../core/weak';
import { DayCalendar } from '../ui/DayCalendar';
import { Guide, type Pose } from '../ui/Guide';
import { BrainDump, CopyButton } from './BrainDump';

const BURST = 5;

type StartFn = (items: QueueItem[], title: string, mode?: 'due' | 'practice') => void;

export function Today({ onStart, onOpenDecks, onOpenWeekly, onOpenHowTo }: { onStart: StartFn; onOpenDecks: () => void; onOpenWeekly: () => void; onOpenHowTo: () => void }) {
  const { stats, queue, next7, settings, weekly, plan, marks, decks, replayed } = useApp();
  const sunday = isWeeklyReviewDay(Date.now());
  const [extraNew, setExtraNew] = useState(false);
  const due = queue.due.filter((i) => isBuilt(i.card));
  const fresh = queue.fresh.filter((i) => isBuilt(i.card));
  const heavy = isHeavyWeek(next7, fresh.length, settings.weeklyCap);
  const newToday = heavy && !extraNew ? [] : fresh;
  const { streak } = stats;
  const { today, week } = plan;
  const lockedConcepts = new Set(queue.locked.map((i) => `${i.deck.id}/${i.card.concept}`)).size;
  const left = [!today.recall && 'recall', !today.reviews && 'reviews'].filter(Boolean) as string[];
  const weak = useMemo(
    () => weakCards(decks, replayed.progress, replayed.scored, queue, Date.now()).slice(0, DRILL_SIZE),
    [decks, replayed, queue],
  );
  // The guide's pose follows the next step you haven't done.
  const next = !today.recall ? 'recall' : !today.patch ? 'patch' : !today.reviews ? 'reviews' : !today.close ? 'close' : null;
  const pose: Pose = next === 'recall' ? 'seated' : next === 'patch' ? 'tree' : next === 'reviews' ? 'warrior' : next === 'close' ? 'downdog' : 'twist';
  const say =
    next === 'recall' ? 'Start with recall: close your notes and explain one concept from memory.'
    : next === 'patch' ? 'Now patch the holes your recall left.'
    : next === 'reviews' ? `Reviews next${due.length ? `: ${due.length} due, in bursts of ${BURST}` : ''}.`
    : next === 'close' ? 'Minimum done. Two minutes to close and the whole plan is done.'
    : 'Full plan done. See you tomorrow.';

  return (
    <div className="screen">
      <h1>Today</h1>
      <Commitment />

      <Guide pose={pose}>
        <p>{say}</p>
      </Guide>

      <div className="stats">
        <div className="stat"><b>{streak.current}</b><span>day streak</span></div>
        <div className="stat"><b>{week.daysMet}/{week.daysSoFar}</b><span>days this week</span></div>
        <div className="stat"><b>{due.length}</b><span>due</span></div>
      </div>

      <div className={`banner ${left.length === 0 ? 'met' : ''}`} role="status">
        <span>
          {left.length === 0
            ? today.patch && today.close
              ? 'Full plan done. Today counts.'
              : 'Minimum done. Today counts.'
            : microDayMet(today)
              ? `Micro-day done (${today.cards} cards${today.recall ? ' + recall' : ''}). ${left.join(' and ')} left for full minimum.`
              : `Minimum: ${left.join(' and ')} left today (or a quick ${MICRO_CARDS}-card burst).`}
        </span>
        <span className="small">{streak.freezeAvailable ? 'Freeze ready' : 'Freeze used'}</span>
      </div>

      <div className="panel">
        <ol className="plan">
          <RecallStep onOpenDecks={onOpenDecks} onStart={onStart} />
          <PatchStep />
          <li className={today.reviews ? 'done' : ''}>
            <span className="num-dot">{today.reviews ? '✓' : 3}</span>
            <div>
              <h3>Reviews <span className="muted small">required · in bursts of {BURST}</span></h3>
              <p className="small muted" style={{ margin: '4px 0 10px' }}>
                {due.length > 0
                  ? `${due.length} due${plan.dueDone ? ` · ${plan.dueDone} done today` : ''}. Do a burst whenever you have a few minutes.`
                  : today.reviews
                    ? 'Nothing due. Done.'
                    : 'Nothing due.'}
                {today.reviews && due.length > 0 && plan.dueDone >= REVIEW_CAP && ` You hit ${REVIEW_CAP} today; the rest wait for tomorrow.`}
              </p>
              {due.length > 0 && (
                <div className="row">
                  <button className="btn primary" onClick={() => onStart(shuffle(due.slice(0, BURST)), `Burst of ${Math.min(BURST, due.length)}`)}>
                    Review {Math.min(BURST, due.length)}
                  </button>
                  {due.length > BURST && (
                    <button className="btn" onClick={() => onStart(interleave(shuffle(due)), 'Daily review')}>All {due.length}</button>
                  )}
                </div>
              )}
              {newToday.length > 0 && (
                <button
                  className="btn quiet"
                  style={{ paddingLeft: 0, marginTop: 4 }}
                  onClick={() => onStart(interleave(shuffle(newToday)), 'New cards')}
                >
                  Learn {newToday.length} new {newToday.length === 1 ? 'card' : 'cards'}{marks.focus.size ? ' from your focus' : ''} →
                </button>
              )}
              {weak.length > 0 && (
                <button
                  className="btn quiet"
                  style={{ paddingLeft: 0, display: 'block' }}
                  onClick={() => onStart(interleave(shuffle(weak)), 'Weak cards', 'practice')}
                >
                  Drill your {weak.length} weakest {weak.length === 1 ? 'card' : 'cards'} (practice, no XP) →
                </button>
              )}
            </div>
          </li>
          <CloseStep />
        </ol>
      </div>

      <p className="small" style={{ margin: '8px 0 0' }}>
        <button className="btn quiet" style={{ paddingLeft: 0 }} onClick={onOpenHowTo}>How to study: the daily and weekly route →</button>
      </p>

      {heavy && fresh.length > 0 && !extraNew && (
        <div className="notice">
          <p style={{ margin: 0 }}>
            The next 7 days already hold {next7.reduce((a, b) => a + b, 0)} reviews. New cards would push the week past
            your limit of {settings.weeklyCap}, so they're held back today.
          </p>
          <button className="btn quiet" style={{ paddingLeft: 0 }} onClick={() => setExtraNew(true)}>
            Add {fresh.length} new anyway
          </button>
        </div>
      )}

      {lockedConcepts > 0 && (
        <div className="notice">
          <p style={{ margin: 0 }}>
            Your focus has {queue.locked.length} new cards waiting for you to study it first. Study it from your notes,
            then add its cards.
          </p>
          <button className="btn quiet" style={{ paddingLeft: 0 }} onClick={onOpenDecks}>Open Decks →</button>
        </div>
      )}

      {(
        <div className={`panel ${sunday ? 'accent' : ''}`} style={{ marginTop: 12 }}>
          <h3>Weekly review{sunday ? ': it’s Sunday' : ''}</h3>
          <p className="muted small" style={{ margin: '4px 0 12px' }}>
            {weekly.deeper.length} to go deeper on · {weekly.upgrade.length} ready to upgrade · {weekly.consolidate.length} to consolidate
          </p>
          <button className={`btn block ${sunday ? 'primary' : ''}`} onClick={onOpenWeekly}>{sunday ? 'Open weekly review' : 'Scorecard and weekly lists'}</button>
        </div>
      )}

      <h2>Days you showed up</h2>
      <div className="panel"><DayCalendar /></div>

      <h2>The week ahead</h2>
      <WeekAhead counts={next7} />

      {queue.unfocused.length > 0 && (
        <p className="muted small">
          {queue.unfocused.length} new cards sit in concepts that aren't a focus. They join when you make their concept a focus.
        </p>
      )}
      {queue.gaps.length > 0 && (
        <p className="notice">
          {queue.gaps.length} {queue.gaps.length === 1 ? 'card is' : 'cards are'} waiting on your notes (marked GAP). See Decks.
        </p>
      )}
    </div>
  );
}

/** Your daily commitment, in your words, at the top of Today. */
function Commitment() {
  const { notes, addNote } = useApp();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(notes.commitment);
  const [saving, setSaving] = useState(false);

  function startEdit() {
    setText(notes.commitment);
    setEditing(true);
  }

  async function save() {
    if (saving) return;
    setSaving(true);
    try {
      await addNote({ note: 'commit', deckId: PLAN, target: 'commitment', text: text.trim() });
      setEditing(false);
    } finally {
      setSaving(false);
    }
  }

  if (editing) {
    return (
      <div style={{ margin: '6px 0 4px' }}>
        <label className="field">
          <span>When and where you study each day. Tell someone, too: a commitment said out loud holds better.</span>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="30 minutes after my morning coffee, every weekday" autoFocus />
        </label>
        <div className="row">
          <button className="btn primary" disabled={saving} onClick={save}>Save</button>
          <button className="btn quiet" disabled={saving} onClick={() => setEditing(false)}>Cancel</button>
        </div>
      </div>
    );
  }
  return notes.commitment ? (
    <p className="commitment" onClick={startEdit} title="Tap to change">“{notes.commitment}”</p>
  ) : (
    <button className="btn quiet" style={{ paddingLeft: 0 }} onClick={startEdit}>Set your daily commitment →</button>
  );
}

function RecallStep({ onOpenDecks, onStart }: { onOpenDecks: () => void; onStart: StartFn }) {
  const { plan, concepts, mark } = useApp();
  const [choice, setChoice] = useState(0);
  // The dump you just saved stays on screen (missed cards, mirror prompt) until you close it.
  const [held, setHeld] = useState<RecallPick | null>(null);
  const { today, recall } = plan;
  const pick: RecallPick | undefined = recall[Math.min(choice, recall.length - 1)];
  const active = held ?? (!today.recall ? pick : undefined);
  const labelOf = (key: string) => concepts.flatMap(({ deck, info }) => info.filter((c) => `${deck.id}/${c.id}` === key)).map((c) => c.label)[0];
  const doneOn = [...new Set(today.dumps.map((d) => labelOf(d.key)).filter(Boolean))];

  return (
    <li className={today.recall ? 'done' : ''}>
      <span className="num-dot">{today.recall ? '✓' : 1}</span>
      <div>
        <h3>Recall <span className="muted small">required · 10 min</span></h3>
        {today.recall && !held && (
          <p className="small muted" style={{ margin: '4px 0 8px' }}>
            Done: {doneOn.join(', ')}.{' '}
            {today.dumps.some((d) => d.depth === 'isolated') && 'One came out as a list. Next time, push for what causes what.'}
          </p>
        )}
        {!active && !today.recall && (
          <>
            <p className="small" style={{ margin: '4px 0 10px' }}>
              Pick a focus first: one or two concepts you need now, for a class, a carousel, or a student's question.
              Without a goal it's hard to tell what's relevant.
            </p>
            <button className="btn primary" onClick={onOpenDecks}>Pick a focus in Decks</button>
          </>
        )}
        {active && !held && (
          <>
            <p className="small" style={{ margin: '4px 0 6px' }}>
              Close your notes. Explain <b>{active.info.label}</b> from memory, then check it against the cards.
              Free recall first, notes second.
            </p>
            <p className="muted small" style={{ margin: '0 0 6px' }}>
              {active.deck.title} · {active.reason === 'focus' ? 'your focus' : `last recalled ${active.sinceLast} days ago, due again`}
            </p>
            {active.why && <p className="why small">Why now: {active.why}</p>}
            {recall.length > 1 && (
              <div className="row" style={{ margin: '6px 0 10px' }}>
                {recall.slice(0, 4).map((r, i) => (
                  <button key={`${r.deck.id}/${r.info.id}`} className={`chip ${i === Math.min(choice, recall.length - 1) ? 'on' : ''}`} onClick={() => setChoice(i)}>
                    {r.info.label}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
        {active && active.info.stage === 'new' && (
          <div className="notice" style={{ marginTop: 6 }}>
            <p style={{ margin: '0 0 8px' }}>You haven't studied {active.info.label} yet. Read that part of your notes, wait a few minutes, then come back and recall it.</p>
            <SourceLink url={active.info.cards.map((c) => safeUrl(c.source_url)).find(Boolean) ?? safeUrl(active.deck.source_url)} />
            <button className="btn block" style={{ marginTop: 8 }} onClick={() => mark({ mark: 'studied', on: true, deckId: active.deck.id, target: active.info.id })}>
              I've studied it
            </button>
          </div>
        )}
        {active && active.info.stage !== 'new' && (
          <BrainDump
            key={`${active.deck.id}/${active.info.id}`}
            deck={active.deck}
            info={active.info}
            onStart={(items, title) => onStart(items, title, 'practice')}
            onSaved={() => setHeld(active)}
            onDone={() => setHeld(null)}
          />
        )}
      </div>
    </li>
  );
}

function PatchStep() {
  const { plan, decks, mark } = useApp();
  const { today, missed } = plan;
  const day = dayKey(Date.now());
  const count = missed.reduce((n, m) => n + m.cardIds.length, 0);
  return (
    <li className={today.patch ? 'done' : ''}>
      <span className="num-dot">{today.patch ? '✓' : 2}</span>
      <div>
        <h3>Patch the holes <span className="muted small">10 min</span></h3>
        {!today.recall && <p className="small muted" style={{ margin: '4px 0 0' }}>After your recall: reread only what it missed.</p>}
        {today.recall && today.patch && <p className="small muted" style={{ margin: '4px 0 0' }}>{count === 0 ? 'Your recall covered everything.' : 'Patched.'}</p>}
        {today.recall && !today.patch && (
          <>
            <p className="small" style={{ margin: '4px 0 8px' }}>
              Your recall missed {count} {count === 1 ? 'card' : 'cards'}. Open your notes for each and find where it connects to what you did remember.
            </p>
            {missed.map((m) => {
              const deck = decks.find((d) => d.id === m.deck.id)!;
              return (
                <details key={`${m.deck.id}/${m.info.id}`} className="small" open={missed.length === 1}>
                  <summary>{m.info.label} · {m.cardIds.length}</summary>
                  <ul className="list">
                    {m.cardIds.map((id) => {
                      const c = deck.cards.find((x) => x.id === id)!;
                      return (
                        <li key={id}>
                          {cardPrompt(c)}
                          <div className="answer small-answer">{cardAnswer(c)}</div>
                          <SourceLink url={safeUrl(c.source_url) ?? safeUrl(deck.source_url)} />
                        </li>
                      );
                    })}
                  </ul>
                </details>
              );
            })}
            <button className="btn block" style={{ marginTop: 10 }} onClick={() => mark({ mark: 'step', on: true, deckId: PLAN, target: stepKey(day, 'patch') })}>
              Patched
            </button>
          </>
        )}
      </div>
    </li>
  );
}

function CloseStep() {
  const { plan, notes, addNote } = useApp();
  const day = dayKey(Date.now());
  const saved = notes.closes.get(day);
  const [cue, setCue] = useState('');
  const [question, setQuestion] = useState('');
  const [change, setChange] = useState('');
  const [saving, setSaving] = useState(false);
  const text = [
    cue.trim() && `Cue: ${cue.trim()}`,
    question.trim() && `Question: ${question.trim()}`,
    change.trim() && `Change tomorrow: ${change.trim()}`,
  ].filter(Boolean).join('\n');

  async function save() {
    if (saving || !text) return;
    setSaving(true);
    try {
      await addNote({ note: 'close', deckId: PLAN, target: day, text });
    } finally {
      setSaving(false);
    }
  }
  return (
    <li className={plan.today.close ? 'done' : ''}>
      <span className="num-dot">{plan.today.close ? '✓' : 4}</span>
      <div>
        <h3>Close <span className="muted small">2 min</span></h3>
        {saved ? (
          <>
            <p className="small" style={{ whiteSpace: 'pre-wrap', margin: '4px 0 8px' }}>{saved}</p>
            <CopyButton text={saved} label="Copy for the topic page in Notion" />
          </>
        ) : (
          <>
            <p className="small muted" style={{ margin: '4px 0 8px' }}>Your session's outputs: one cue for the Cue Bank, one question for the topic page, and one thing to do differently tomorrow.</p>
            <label className="field"><span>One cue</span><input value={cue} onChange={(e) => setCue(e.target.value)} /></label>
            <label className="field"><span>One question</span><input value={question} onChange={(e) => setQuestion(e.target.value)} /></label>
            <label className="field"><span>One change for tomorrow</span><input value={change} onChange={(e) => setChange(e.target.value)} /></label>
            <button className="btn block" disabled={saving || !text} onClick={save}>Save the close</button>
          </>
        )}
      </div>
    </li>
  );
}

function WeekAhead({ counts }: { counts: number[] }) {
  const today = dayKey(Date.now());
  const max = Math.max(1, ...counts);
  const label = (i: number) =>
    i === 0 ? 'Today' : dayStart(addDays(today, i)).toLocaleDateString(undefined, { weekday: 'narrow' });
  return (
    <div className="panel">
      <div className="week-bars" role="img" aria-label={`Reviews scheduled: ${counts.map((n, i) => `${i === 0 ? 'today' : `day ${i + 1}`} ${n}`).join(', ')}`}>
        {counts.map((n, i) => (
          <div key={i} className={n ? '' : 'zero'} style={{ height: `${(n / max) * 100}%` }} title={`${n} reviews`} />
        ))}
      </div>
      <div className="week-labels num">{counts.map((n, i) => <span key={i}>{n}</span>)}</div>
      <div className="week-labels">{counts.map((_, i) => <span key={i}>{label(i)}</span>)}</div>
      <p className="muted small" style={{ margin: '8px 0 0' }}>
        {counts.reduce((a, b) => a + b, 0)} reviews already scheduled. Overdue cards count toward today.
      </p>
    </div>
  );
}
