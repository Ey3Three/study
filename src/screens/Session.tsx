// A review session: one card at a time, then a short summary.
import { useState } from 'react';
import { ClassifyCard } from '../cards/ClassifyCard';
import { FlipCard } from '../cards/FlipCard';
import { MapCard } from '../cards/MapCard';
import { McCard } from '../cards/McCard';
import { RewriteCard } from '../cards/RewriteCard';
import type { CardProps } from '../cards/shared';
import type { QueueItem } from '../core/queue';
import { isLeech } from '../core/mastery';
import { cardKey, cardTypeOf, type Grade } from '../core/types';
import { useApp } from '../state';
import { playChime } from '../ui/sound';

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

  const item = queue[index];
  const finished = index >= queue.length;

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
        <button className="btn quiet small" disabled={suspending} onClick={suspend}>Suspend this card</button>
      </div>
    </div>
  );
}

