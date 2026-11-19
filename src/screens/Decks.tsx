// Decks: level and XP per deck, practice any time, and cards waiting on your notes.
import { useState } from 'react';
import { isNew } from '../core/fsrs';
import { shuffle, type QueueItem } from '../core/queue';
import { levelFor } from '../core/scoring';
import { cardKey, cardTypeOf, hasGap, type Deck } from '../core/types';
import { DECKS } from '../decks';
import { useApp } from '../state';

const BUILT = new Set(['mc', 'flip']);

export function Decks({ onStart }: { onStart: (items: QueueItem[], title: string, mode: 'practice') => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const deck = DECKS.find((d) => d.id === open);
  if (deck) return <DeckDetail deck={deck} onBack={() => setOpen(null)} onStart={onStart} />;

  return (
    <div className="screen">
      <h1>Decks</h1>
      <ul className="list decks" style={{ marginTop: 12 }}>
        {DECKS.map((d) => (
          <li key={d.id}>
            <DeckSummary deck={d} onOpen={() => setOpen(d.id)} />
          </li>
        ))}
      </ul>
      <p className="muted small">Add a deck by putting a JSON file in the decks folder. The README explains how.</p>
    </div>
  );
}

function useDeckNumbers(deck: Deck) {
  const { stats, replayed, queue } = useApp();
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
  };
}

function DeckSummary({ deck, onOpen }: { deck: Deck; onOpen: () => void }) {
  const n = useDeckNumbers(deck);
  return (
    <button className="btn block" style={{ display: 'block', textAlign: 'left', padding: 16, height: 'auto' }} onClick={onOpen}>
      <div className="deck-head">
        <h3>{deck.title}</h3>
        <span className="pill">Level {n.level.level}</span>
      </div>
      <div className="bar" style={{ margin: '10px 0 6px' }} aria-label={`${n.level.into} of ${n.level.span} XP to next level`}>
        <i style={{ width: `${(n.level.into / n.level.span) * 100}%` }} />
      </div>
      <div className="muted small num">
        {deck.cards.length} cards · {n.learned} started · {n.due} due{n.gaps ? ` · ${n.gaps} GAP` : ''} · {n.xp} XP
      </div>
    </button>
  );
}

function DeckDetail({ deck, onBack, onStart }: { deck: Deck; onBack: () => void; onStart: (items: QueueItem[], title: string, mode: 'practice') => void }) {
  const n = useDeckNumbers(deck);
  const { replayed } = useApp();
  const playable = deck.cards.filter((c) => !hasGap(c) && BUILT.has(cardTypeOf(c)));
  const gapCards = deck.cards.filter(hasGap);
  const toConfirm = deck.cards.filter((c) => c.to_confirm?.length);
  const conceptLabel = (id?: string) => deck.concepts?.find((c) => c.id === id)?.label ?? id ?? 'none';

  return (
    <div className="screen">
      <button className="btn quiet" style={{ paddingLeft: 0 }} onClick={onBack}>← Decks</button>
      <h1>{deck.title}</h1>
      <p className="muted num" style={{ margin: '4px 0 12px' }}>
        Level {n.level.level} · {n.level.into} / {n.level.span} XP to level {n.level.level + 1}
      </p>
      <div className="bar"><i style={{ width: `${(n.level.into / n.level.span) * 100}%` }} /></div>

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

      {deck.source_url && deck.source_url !== 'GAP' && (
        <p className="small"><a href={deck.source_url} target="_blank" rel="noreferrer">Source notes in Notion ↗</a></p>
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
          <p className="muted small">I tagged these cards with a concept from your MI map. Confirm or change each tag in the deck file, then remove its "to_confirm" line.</p>
          <ul className="list">
            {toConfirm.map((c) => (
              <li key={c.id}>
                <b>{c.id}</b> → {conceptLabel(c.concept)}
                <div className="muted small">{'q' in c ? c.q : c.front}</div>
              </li>
            ))}
          </ul>
        </>
      )}

      <h2>Cards</h2>
      <ul className="list">
        {deck.cards.map((c) => {
          const p = replayed.progress.get(cardKey(deck.id, c.id));
          const status = hasGap(c) ? 'GAP' : !p || isNew(p.fsrs) ? 'new' : `back ${p.fsrs.due.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
          return (
            <li key={c.id} className="small">
              <div className="deck-head"><span>{'q' in c ? c.q : c.front}</span><span className="muted" style={{ whiteSpace: 'nowrap' }}>{status}</span></div>
            </li>
          );
        })}
        {deck.cards.length === 0 && <li className="muted small">No cards yet. Add them to decks/{deck.id}.json from your notes.</li>}
      </ul>
    </div>
  );
}
