// Decks: level and mastery per deck, concepts to study, practice any time, and cards waiting on your notes.
import { conceptsInProgress, MAX_FOCUS } from '../core/plan';
import { useState } from 'react';
import { sourceWhere } from '../cards/shared';
import { isNew } from '../core/fsrs';
import { isLeech, STAGES, type ConceptInfo, type Stage } from '../core/mastery';
import { shuffle, type QueueItem } from '../core/queue';
import { levelFor } from '../core/scoring';
import { cardAnswer, cardKey, cardPrompt, hasGap, isBuilt, MINE, safeUrl, type Card, type Deck } from '../core/types';
import { Importance } from '../ui/Importance';
import { BrainDump, DumpHistory } from './BrainDump';
import { UserCardForm } from './UserCardForm';
import { useApp } from '../state';

type StartFn = (items: QueueItem[], title: string, mode: 'practice') => void;

export function Decks({ onStart }: { onStart: StartFn }) {
  const { decks } = useApp();
  const [open, setOpen] = useState<string | null>(null);
  if (open === MINE) return <MineDetail onBack={() => setOpen(null)} onStart={onStart} />;
  const deck = decks.find((d) => d.id === open);
  if (deck) return <DeckDetail deck={deck} onBack={() => setOpen(null)} onStart={onStart} />;

  return (
    <div className="screen">
      <h1>Decks</h1>
      <ul className="list decks" style={{ marginTop: 12 }}>
        {decks.map((d) => (
          <li key={d.id}>
            <DeckSummary deck={d} onOpen={() => setOpen(d.id)} />
          </li>
        ))}
      </ul>
      {!decks.some((d) => d.id === MINE) && (
        <button className="btn block" onClick={() => setOpen(MINE)}>Write your own card</button>
      )}
      <p className="muted small">Add a deck by putting a JSON file in the decks folder. The README explains how.</p>
    </div>
  );
}

function useDeckNumbers(deck: Deck) {
  const { stats, replayed, queue, concepts } = useApp();
  const xp = stats.xpByDeck.get(deck.id) ?? 0;
  let learned = 0;
  for (const c of deck.cards) {
    const p = replayed.progress.get(cardKey(deck.id, c.id));
    if (p && !isNew(p.fsrs)) learned++;
  }
  return {
    xp,
    level: levelFor(xp),
    learned,
    due: queue.due.filter((i) => i.deck.id === deck.id).length,
    gaps: deck.cards.filter(hasGap).length,
    concepts: concepts.find((c) => c.deck.id === deck.id)?.info ?? [],
  };
}

const stageLabel = (s: Stage) => STAGES.find((x) => x.id === s)!.label;

/** How full a concept's ring is: empty when new, filling through rookie as its cards hold, then ranger and retired. */
export function ringFill(c: ConceptInfo): number {
  if (c.stage === 'retired') return 1;
  if (c.stage === 'ranger') return 0.8;
  if (c.stage === 'rookie') return 0.2 + 0.45 * (c.playable.length ? c.steady / c.playable.length : 0);
  return 0;
}

/** A small ring per concept, filled by its stage. */
export function StageRing({ c, size = 22 }: { c: ConceptInfo; size?: number }) {
  return (
    <span
      className={`ring st-${c.stage}`}
      style={{ width: size, height: size, ['--fill' as string]: `${ringFill(c) * 360}deg` }}
      title={`${c.label}: ${stageLabel(c.stage)}`}
      aria-label={`${c.label}: ${stageLabel(c.stage)}`}
      role="img"
    />
  );
}

/** Every concept in a deck as a row of rings, with the stage counts under it. */
function RingStrip({ info }: { info: ConceptInfo[] }) {
  if (info.length === 0) return null;
  const counts = STAGES.map((s) => ({ ...s, n: info.filter((i) => i.stage === s.id).length }));
  return (
    <>
      <span className="ring-strip">{info.map((c) => <StageRing key={c.id} c={c} size={18} />)}</span>
      <span className="stage-key small muted">
        {counts.map((c) => (
          <span key={c.id}><i className={`dot st-${c.id}`} />{c.n} {c.label.toLowerCase()}</span>
        ))}
      </span>
    </>
  );
}

function DeckSummary({ deck, onOpen }: { deck: Deck; onOpen: () => void }) {
  const n = useDeckNumbers(deck);
  return (
    <button className="btn block" style={{ display: 'block', textAlign: 'left', padding: 16, height: 'auto' }} onClick={onOpen}>
      <span className="deck-head">
        <span className="deck-title">{deck.title}</span>
        <span className="pill">Level {n.level.level}</span>
      </span>
      <span className="bar" style={{ display: 'block', margin: '10px 0 6px' }} aria-label={`${n.level.into} of ${n.level.span} XP to next level`}>
        <i style={{ width: `${(n.level.into / n.level.span) * 100}%` }} />
      </span>
      <span className="muted small num" style={{ display: 'block' }}>
        {deck.cards.length} cards · {n.learned} started · {n.due} due{n.gaps ? ` · ${n.gaps} GAP` : ''} · {n.xp} XP
      </span>
      <RingStrip info={n.concepts} />
    </button>
  );
}

function DeckDetail({ deck, onBack, onStart }: { deck: Deck; onBack: () => void; onStart: StartFn }) {
  const n = useDeckNumbers(deck);
  const { marks } = useApp();
  const [conceptId, setConceptId] = useState<string | null>(null);
  const concept = n.concepts.find((c) => c.id === conceptId);
  if (concept) return <ConceptDetail key={concept.id} deck={deck} info={concept} onBack={() => setConceptId(null)} onStart={onStart} />;

  const playable = deck.cards.filter((c) => !hasGap(c) && isBuilt(c) && !marks.suspended.has(cardKey(deck.id, c.id)));
  const gapCards = deck.cards.filter(hasGap);
  const toConfirm = deck.cards.filter((c) => c.to_confirm?.length);
  const conceptLabel = (id?: string) => deck.concepts?.find((c) => c.id === id)?.label ?? id ?? 'none';
  const deckSource = safeUrl(deck.source_url);

  return (
    <div className="screen">
      <button className="btn quiet" style={{ paddingLeft: 0 }} onClick={onBack}>← Decks</button>
      <h1>{deck.title}</h1>
      <p className="muted num" style={{ margin: '4px 0 12px' }}>
        Level {n.level.level} · {n.level.into} / {n.level.span} XP to level {n.level.level + 1}
      </p>
      <div className="bar"><i style={{ width: `${(n.level.into / n.level.span) * 100}%` }} /></div>

      {n.concepts.length > 0 && (
        <>
          <h2>Concepts</h2>
          <RingStrip info={n.concepts} />
          <ul className="list" style={{ marginTop: 8 }}>
            {n.concepts.map((c) => (
              <li key={c.id}>
                <button className="row-btn" onClick={() => setConceptId(c.id)}>
                  <StageRing c={c} />
                  <span style={{ flex: 1 }}>
                    {c.label}
                    {c.importance != null && <span className="imp" title="Your importance rating">{c.importance}/10</span>}
                    <span className="muted small num" style={{ display: 'block' }}>
                      {c.stage === 'new'
                        ? `${c.playable.length} cards to add once you've studied it`
                        : `${c.steady} of ${c.playable.length} cards steady`}
                    </span>
                  </span>
                  <span className={`pill st-${c.stage}`}>{stageLabel(c.stage)}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="panel" style={{ marginTop: 16 }}>
        <h3>Practice anyway</h3>
        <p className="muted small" style={{ margin: '4px 0 12px' }}>
          Drill every card in this deck, any time. Practice earns no XP and doesn't change when cards come back.
        </p>
        <button
          className="btn block"
          disabled={playable.length === 0}
          onClick={() => onStart(shuffle(playable).map((card) => ({ deck, card, isNew: false })), deck.title, 'practice')}
        >
          Practice {playable.length} cards
        </button>
      </div>

      {deckSource && (
        <p className="small"><a href={deckSource} target="_blank" rel="noreferrer">Source notes {sourceWhere(deckSource)}</a></p>
      )}

      {gapCards.length > 0 && (
        <>
          <h2>Needs your notes</h2>
          <ul className="list">
            {gapCards.map((c) => <li key={c.id}><b>{c.id}</b> <span className="muted small">has GAP fields; it stays out of reviews until you fill them.</span></li>)}
          </ul>
        </>
      )}

      {toConfirm.length > 0 && (
        <>
          <h2>Please confirm</h2>
          <p className="muted small">These cards have tags suggested for you to check. Confirm or change each one in Notion (or the deck file), then clear its "to_confirm" mark.</p>
          <ul className="list">
            {toConfirm.map((c) => (
              <li key={c.id}>
                <b>{c.id}</b> → {conceptLabel(c.concept)}
                <div className="muted small">{cardPrompt(c)}</div>
              </li>
            ))}
          </ul>
        </>
      )}

      <h2>Cards</h2>
      <CardList deck={deck} cards={deck.cards} />
    </div>
  );
}

function ConceptDetail({ deck, info, onBack, onStart }: { deck: Deck; info: ConceptInfo; onBack: () => void; onStart: StartFn }) {
  const { mark, concepts, settings } = useApp();
  const [anyway, setAnyway] = useState(false);
  const busy = conceptsInProgress(concepts).filter((b) => !(b.deck.id === deck.id && b.concept.id === info.id));
  const atCap = settings.conceptCap > 0 && busy.length >= settings.conceptCap;
  const stage = STAGES.find((s) => s.id === info.stage)!;
  const source = info.cards.map((c) => safeUrl(c.source_url)).find(Boolean) ?? safeUrl(deck.source_url);
  const set = (m: 'studied' | 'retired', on: boolean) => mark({ mark: m, on, deckId: deck.id, target: info.id });
  const built = info.playable.filter(isBuilt);

  return (
    <div className="screen">
      <button className="btn quiet" style={{ paddingLeft: 0 }} onClick={onBack}>← {deck.title}</button>
      <h1>{info.label}</h1>
      <p style={{ margin: '6px 0 0' }}>
        <span className={`pill st-${info.stage}`}>{stage.label}</span>{' '}
        <span className="muted small">{stage.hint}</span>
      </p>

      <FocusPanel deck={deck} info={info} />

      {info.stage === 'new' && (
        <div className="panel" style={{ marginTop: 16 }}>
          <h3>Study it first</h3>
          <p className="small" style={{ margin: '6px 0 12px' }}>
            Learn the idea before you drill it. Read this part of your notes, then try to explain it out loud without
            looking. When you can, add its {info.playable.length} cards to your reviews.
          </p>
          {source && (
            <p className="small" style={{ margin: '0 0 12px' }}>
              <a href={source} target="_blank" rel="noreferrer">Open your notes {sourceWhere(source)}</a>
            </p>
          )}
          {atCap && !anyway ? (
            <>
              <p className="small" style={{ margin: '0 0 12px' }}>
                You have {busy.length} concepts in progress: {busy.map((b) => b.concept.label).join(', ')}. One or two at a
                time keeps them from crowding each other out. Preview this one now (read the cards below), and add its
                cards once one of those is steady.
              </p>
              <button className="btn block" disabled={info.playable.length === 0} onClick={() => setAnyway(true)}>
                Add its cards anyway
              </button>
            </>
          ) : (
            <button className="btn primary block" disabled={info.playable.length === 0} onClick={() => set('studied', true)}>
              I've studied it. Add its cards
            </button>
          )}
        </div>
      )}

      {info.stage !== 'new' && (
        <div className="panel" style={{ marginTop: 16 }}>
          <p className="num" style={{ margin: 0 }}>
            <b>{info.steady}</b> of {info.playable.length} cards steady <span className="muted small">(holding for a week or more)</span>
          </p>
          <div className="bar" style={{ marginTop: 8 }}><i style={{ width: `${info.playable.length ? (info.steady / info.playable.length) * 100 : 0}%` }} /></div>
          <button
            className="btn block"
            style={{ marginTop: 12 }}
            disabled={built.length === 0}
            onClick={() => onStart(shuffle(built).map((card) => ({ deck, card, isNew: false })), info.label, 'practice')}
          >
            Practice this concept <span className="muted small">no XP</span>
          </button>
        </div>
      )}

      {info.stage === 'rookie' && (
        <p className="muted small">
          To reach ranger: {info.clean ? '✓ a clean brain dump' : 'a brain dump that covers every card'}, and{' '}
          {info.steady === info.playable.length ? '✓ every card holding for a week' : `${info.playable.length - info.steady} more cards holding for a week`}.
        </p>
      )}

      <div className="panel">
        <Importance deckId={deck.id} conceptId={info.id} value={info.importance} />
      </div>

      {info.stage !== 'new' && <BrainDump deck={deck} info={info} onStart={onStart} />}

      {info.stage === 'ranger' && (
        <div className="panel">
          <h3>Did it show up in class?</h3>
          <p className="small" style={{ margin: '6px 0 12px' }}>
            Your Saturday audit: if this came out in the room without you planning it, it's yours. Mark it retired.
            Its cards keep coming back, further apart.
          </p>
          <button className="btn block" onClick={() => set('retired', true)}>It showed up. Mark retired</button>
        </div>
      )}
      {info.stage === 'retired' && (
        <p className="small"><button className="btn quiet" style={{ paddingLeft: 0 }} onClick={() => set('retired', false)}>Undo retired</button></p>
      )}

      <DumpHistory info={info} />

      <h2>Cards</h2>
      {info.stage === 'new' ? (
        <details className="panel">
          <summary>Read the cards with their answers</summary>
          <CardList deck={deck} cards={info.cards} showAnswers />
        </details>
      ) : (
        <CardList deck={deck} cards={info.cards} />
      )}
    </div>
  );
}

/** Make a concept one of your 1–2 focus concepts, with why it matters now. New cards come only from your focus. */
function FocusPanel({ deck, info }: { deck: Deck; info: ConceptInfo }) {
  const { marks, notes, mark, addNote } = useApp();
  const key = `${deck.id}/${info.id}`;
  const on = marks.focus.has(key);
  const savedWhy = notes.whys.get(key) ?? '';
  const [editing, setEditing] = useState(false);
  const [why, setWhy] = useState(savedWhy);
  const [saving, setSaving] = useState(false);
  const full = !on && marks.focus.size >= MAX_FOCUS;

  function startEdit() {
    setWhy(savedWhy);
    setEditing(true);
  }

  async function save() {
    if (saving || !why.trim()) return;
    setSaving(true);
    try {
      if (why.trim() !== savedWhy) await addNote({ note: 'why', deckId: deck.id, target: info.id, text: why.trim() });
      if (!on) await mark({ mark: 'focus', on: true, deckId: deck.id, target: info.id });
      setEditing(false);
    } finally {
      setSaving(false);
    }
  }

  if (editing) {
    return (
      <div className="panel accent" style={{ marginTop: 16 }}>
        <h3>Why does {info.label} matter now?</h3>
        <label className="field">
          <span>A class this week, a carousel, a student's question. One line.</span>
          <input value={why} onChange={(e) => setWhy(e.target.value)} autoFocus />
        </label>
        <div className="row">
          <button className="btn primary" disabled={saving || !why.trim()} onClick={save}>{on ? 'Save' : 'Make it a focus'}</button>
          <button className="btn quiet" disabled={saving} onClick={() => setEditing(false)}>Cancel</button>
        </div>
      </div>
    );
  }
  if (on) {
    return (
      <div className="panel accent" style={{ marginTop: 16 }}>
        <h3>Your focus</h3>
        {savedWhy && <p className="why small">Why now: {savedWhy}</p>}
        <div className="row">
          <button className="btn quiet" style={{ paddingLeft: 0 }} onClick={startEdit}>Edit why</button>
          <button className="btn quiet" onClick={() => mark({ mark: 'focus', on: false, deckId: deck.id, target: info.id })}>Stop focusing</button>
        </div>
      </div>
    );
  }
  return (
    <div className="panel" style={{ marginTop: 16 }}>
      <p className="small" style={{ margin: '0 0 10px' }}>
        Not a focus right now: its cards you've started stay in reviews, but no new ones join.
        {full && ` You have ${MAX_FOCUS} focus concepts already; stop one first.`}
      </p>
      <button className="btn block" disabled={full} onClick={startEdit}>Make this a focus</button>
    </div>
  );
}

function CardList({ deck, cards, showAnswers = false }: { deck: Deck; cards: Card[]; showAnswers?: boolean }) {
  const { replayed, marks, mark, notes } = useApp();
  if (cards.length === 0) return <p className="muted small">No cards yet. Add them to decks/{deck.id}.json from your notes.</p>;
  return (
    <ul className="list">
      {cards.map((c) => {
        const key = cardKey(deck.id, c.id);
        const p = replayed.progress.get(key);
        const suspended = marks.suspended.has(key);
        const status = hasGap(c)
          ? 'GAP'
          : suspended
            ? 'suspended'
            : !p || isNew(p.fsrs)
              ? 'new'
              : `back ${p.fsrs.due.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
        return (
          <li key={c.id} className="small">
            <div className="deck-head">
              <span>{cardPrompt(c)}</span>
              <span className="muted" style={{ whiteSpace: 'nowrap' }}>{status}</span>
            </div>
            {showAnswers && !hasGap(c) && <div className="answer small-answer">{cardAnswer(c)}</div>}
            {notes.hooks.get(key) && <div className="muted">Your hook: {notes.hooks.get(key)}</div>}
            {isLeech(p) && <span className="pill">Leech: forgotten {p!.fsrs.lapses} times. Worth rewriting in your notes</span>}
            {suspended && (
              <button className="btn quiet small" style={{ paddingLeft: 0, minHeight: 32 }} onClick={() => mark({ mark: 'suspended', on: false, deckId: deck.id, target: c.id })}>
                Bring it back
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function MineDetail({ onBack, onStart }: { onBack: () => void; onStart: StartFn }) {
  const { notes, decks, marks, mark, saveUserCard } = useApp();
  const deck = decks.find((d) => d.id === MINE);
  const [editing, setEditing] = useState<string | 'new' | null>(notes.userCards.length ? null : 'new');
  const n = useDeckNumbers(deck ?? { id: MINE, title: 'Your cards', cards: [] });
  const playable = deck ? deck.cards.filter((c) => !marks.suspended.has(cardKey(MINE, c.id))) : [];
  const fromLabel = (key: string) => {
    const [deckId, cardId] = key.split('/');
    const d = decks.find((x) => x.id === deckId);
    const c = d?.cards.find((x) => x.id === cardId);
    return c ? cardPrompt(c) : key;
  };

  return (
    <div className="screen">
      <button className="btn quiet" style={{ paddingLeft: 0 }} onClick={onBack}>← Decks</button>
      <h1>Your cards</h1>
      <p className="muted small" style={{ margin: '4px 0 12px' }}>
        Cards you wrote yourself, often the harder ones from your weekly review. They're reviewed like flip cards.
        Level {n.level.level} · {n.xp} XP.
      </p>

      {editing === 'new' ? (
        <div className="panel"><UserCardForm onDone={() => setEditing(null)} /></div>
      ) : (
        <button className="btn primary block" onClick={() => setEditing('new')}>Write a card</button>
      )}

      {deck && playable.length > 0 && (
        <button
          className="btn block"
          style={{ marginTop: 8 }}
          onClick={() => onStart(shuffle(playable).map((card) => ({ deck, card, isNew: false })), 'Your cards', 'practice')}
        >
          Practice {playable.length} {playable.length === 1 ? 'card' : 'cards'} <span className="muted small">no XP</span>
        </button>
      )}

      <ul className="list" style={{ marginTop: 12 }}>
        {notes.userCards.map((c) => {
          const suspended = marks.suspended.has(cardKey(MINE, c.id));
          return (
            <li key={c.id}>
              {editing === c.id ? (
                <UserCardForm cardId={c.id} initial={c} from={c.from} onDone={() => setEditing(null)} />
              ) : (
                <>
                  <div className="deck-head">
                    <div>{c.front}</div>
                    {suspended && <span className="muted small" style={{ whiteSpace: 'nowrap' }}>suspended</span>}
                  </div>
                  <div className="answer small-answer">{c.back}</div>
                  {c.from.length > 0 && <div className="muted small">Grew from: {c.from.map(fromLabel).join('; ')}</div>}
                  <div className="row">
                    {suspended && (
                      <button
                        className="btn quiet small"
                        style={{ paddingLeft: 0, minHeight: 36 }}
                        onClick={() => mark({ mark: 'suspended', on: false, deckId: MINE, target: c.id })}
                      >
                        Bring it back
                      </button>
                    )}
                    <button className="btn quiet small" style={{ paddingLeft: suspended ? undefined : 0, minHeight: 36 }} onClick={() => setEditing(c.id)}>Edit</button>
                    <button
                      className="btn quiet small"
                      style={{ minHeight: 36 }}
                      onClick={() => confirm('Remove this card? Its review history stays in your log.') && saveUserCard({ cardId: c.id, front: c.front, back: c.back, removed: true })}
                    >
                      Remove
                    </button>
                  </div>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
