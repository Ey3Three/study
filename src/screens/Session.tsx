// A review session: one card at a time, then a short summary.
import { useEffect, useState } from 'react';
import { ClassifyCard } from '../cards/ClassifyCard';
import { FlipCard } from '../cards/FlipCard';
import { MapCard } from '../cards/MapCard';
import { McCard } from '../cards/McCard';
import { RewriteCard } from '../cards/RewriteCard';
import type { CardProps } from '../cards/shared';
import type { QueueItem } from '../core/queue';
import { isLeech } from '../core/mastery';
import { cardAnswer, cardKey, cardPrompt, cardTypeOf, type Grade } from '../core/types';
import { useApp } from '../state';
import { playChime } from '../ui/sound';
import { UserCardForm } from './UserCardForm';

interface Props {
  items: QueueItem[];
  mode: 'due' | 'practice';
  title: string;
  onExit: () => void;
}

export function Session({ items, mode: startMode, title, onExit }: Props) {
  const { record, settings, stats, mark, replayed } = useApp();
  const [queue, setQueue] = useState(items);
  const [mode, setMode] = useState(startMode);
  const [index, setIndex] = useState(0);
  const [missed, setMissed] = useState<QueueItem[]>([]);
  const [tally, setTally] = useState({ answered: 0, right: 0, xp: 0 });
  const [suspending, setSuspending] = useState(false);
  const [editing, setEditing] = useState(false);
  const [suspendOnRewrite, setSuspendOnRewrite] = useState(true);

  const item = queue[index];
  const finished = index >= queue.length;

  useEffect(() => {
    setEditing(false);
  }, [index]);

  useEffect(() => {
    if (finished || editing) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'e' || e.key === 'E') {
        e.preventDefault();
        setEditing(true);
      } else if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        void suspend();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [finished, editing, item, suspending]);

  async function onGrade(grade: Grade, text?: string) {
    if (grade > 1 && settings.sound) playChime();
    if (grade === 1) setMissed((m) => [...m, item]);
    const xp = await record(item, grade, mode, text);
    setTally((t) => ({ answered: t.answered + 1, right: t.right + (grade > 1 ? 1 : 0), xp: t.xp + xp }));
    return xp;
  }

  function oneMoreLook() {
    setQueue(missed);
    setMissed([]);
    setMode('practice');
    setTally({ answered: 0, right: 0, xp: 0 });
    setIndex(0);
  }

  if (finished) {
    return (
      <div className="screen session">
        <h1>Session done</h1>
        <div className="panel center animate" style={{ marginTop: 16 }}>
          <div className="big">{mode === 'practice' ? `${tally.right} / ${tally.answered}` : `+${tally.xp} XP`}</div>
          <p className="muted num">
            {mode === 'practice'
              ? `Practice (no XP) · ${stats.streak.current}-day streak`
              : `${tally.right} of ${tally.answered} recalled · ${stats.streak.current}-day streak`}
          </p>
        </div>
        {missed.length > 0 && (
          <div className="panel">
            <p style={{ marginTop: 0 }}>
              You missed {missed.length} {missed.length === 1 ? 'card' : 'cards'}. They come back on their own soon.
              A second look now helps them stick (practice, no XP).
            </p>
            <button className="btn block" onClick={oneMoreLook}>One more look</button>
          </div>
        )}
        <div className="panel" style={{ marginTop: 12 }}>
          <p className="small muted" style={{ margin: 0 }}>
            <b>Consolidate:</b> Take 8–10 min of quiet rest (no scrolling) or explain 1 concept aloud for 3 min — actual explanation locks in 1-week retention.
          </p>
        </div>
        <button className="btn primary block" style={{ marginTop: 16 }} onClick={onExit}>Done</button>
      </div>
    );
  }

  const key = cardKey(item.deck.id, item.card.id);
  const leech = isLeech(replayed.progress.get(key));
  async function suspend() {
    if (suspending || !item) return;
    setSuspending(true);
    try {
      const targetKey = cardKey(item.deck.id, item.card.id);
      await mark({ mark: 'suspended', on: true, deckId: item.deck.id, target: item.card.id });
      setMissed((m) => m.filter((x) => cardKey(x.deck.id, x.card.id) !== targetKey));
      setIndex((i) => i + 1);
    } finally {
      setSuspending(false);
    }
  }

  const props: CardProps = { item, mode, onGrade, onNext: () => setIndex((i) => i + 1) };
  const type = cardTypeOf(item.card);

  return (
    <div className="screen session">
      <div className="progress-line">
        <button className="btn quiet" style={{ paddingLeft: 0 }} onClick={onExit}>← End</button>
        <span>{mode === 'practice' ? 'Practice · ' : ''}{title}</span>
        <span className="num">{index + 1} / {queue.length}</span>
      </div>
      <div className="bar" aria-hidden="true"><i style={{ width: `${(index / queue.length) * 100}%` }} /></div>
      {type === 'mc' && <McCard key={`${index}-${item.card.id}`} {...props} />}
      {type === 'flip' && <FlipCard key={`${index}-${item.card.id}`} {...props} />}
      {type === 'classify' && <ClassifyCard key={`${index}-${item.card.id}`} {...props} />}
      {type === 'rewrite' && <RewriteCard key={`${index}-${item.card.id}`} {...props} />}
      {type === 'map' && <MapCard key={`${index}-${item.card.id}`} {...props} />}
      <div className="card-tools">
        {leech && (
          <span className="pill" title="Forgotten 8 or more times after learning it">
            Leech: worth rewriting in your notes
          </span>
        )}
        <button className="btn quiet small" onClick={() => setEditing((v) => !v)}>
          {editing ? 'Close editor' : item.deck.id === 'mine' ? 'Edit card (E)' : 'Rewrite / split (E)'}
        </button>
        <button className="btn quiet small" disabled={suspending} onClick={suspend}>Suspend (S)</button>
      </div>
      {editing && (
        <div className="panel" style={{ marginTop: 12 }}>
          <h3 style={{ marginTop: 0 }}>
            {item.deck.id === 'mine' ? 'Edit card' : 'Rewrite or split into Your cards'}
          </h3>
          {item.deck.id !== 'mine' && (
            <label className="toggle small" style={{ minHeight: 36, marginBottom: 8 }}>
              <span>Suspend original card after saving rewrite</span>
              <input type="checkbox" checked={suspendOnRewrite} onChange={(e) => setSuspendOnRewrite(e.target.checked)} />
            </label>
          )}
          <UserCardForm
            cardId={item.deck.id === 'mine' ? item.card.id : undefined}
            initial={{ front: cardPrompt(item.card), back: cardAnswer(item.card) }}
            from={item.deck.id === 'mine' ? undefined : [key]}
            hint={item.deck.id === 'mine' ? 'Updates this card in place.' : 'Make it atomic or use Cloze. Saved to Your cards and synced to Flashcards [EB].'}
            onDone={async (saved) => {
              setEditing(false);
              if (saved && item.deck.id !== 'mine' && suspendOnRewrite) {
                await suspend();
              }
            }}
          />
        </div>
      )}
    </div>
  );
}

