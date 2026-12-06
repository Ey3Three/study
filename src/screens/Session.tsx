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
import { cardKey, cardPrompt, cardTypeOf, type Card, type Grade } from '../core/types';
import { canSpeak, speak, stopSpeaking } from '../ui/voice';
import { useApp } from '../state';
import { playChime } from '../ui/sound';

interface Props {
  items: QueueItem[];
  mode: 'due' | 'practice';
  title: string;
  onExit: () => void;
}

export function Session({ items, mode: startMode, title, onExit }: Props) {
  const { record, settings, stats, mark, replayed, updateSettings } = useApp();
  const [queue, setQueue] = useState(items);
  const [mode, setMode] = useState(startMode);
  const [index, setIndex] = useState(0);
  const [missed, setMissed] = useState<QueueItem[]>([]);
  const [tally, setTally] = useState({ answered: 0, right: 0, xp: 0 });

  const item = queue[index];
  const finished = index >= queue.length;
  const voice = canSpeak && settings.voice;

  // Voice mode reads each card as it comes up.
  useEffect(() => {
    if (voice && item) speak(spokenPrompt(item.card));
    return () => stopSpeaking();
  }, [voice, item]);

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
    setIndex(0);
  }

  if (finished) {
    return (
      <div className="screen session">
        <h1>Session done</h1>
        <div className="panel center animate" style={{ marginTop: 16 }}>
          <div className="big">+{tally.xp} XP</div>
          <p className="muted num">
            {tally.right} of {tally.answered} recalled · {stats.streak.current}-day streak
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
    await mark({ mark: 'suspended', on: true, deckId: item.deck.id, target: item.card.id });
    setIndex((i) => i + 1);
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
      {canSpeak && (
        <div className="voice-row">
          <button
            className={`btn small ${voice ? 'listening' : ''}`}
            aria-pressed={voice}
            onClick={() => updateSettings({ voice: !settings.voice })}
          >
            Voice {voice ? 'on' : 'off'}
          </button>
          {voice && <button className="btn quiet small" onClick={() => speak(spokenPrompt(item.card))}>Read it again</button>}
        </div>
      )}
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
        <button className="btn quiet small" onClick={suspend}>Suspend this card</button>
      </div>
    </div>
  );
}

/** What voice mode reads for a card: the question, plus the options on multiple choice and classify cards. */
function spokenPrompt(card: Card): string {
  if ('q' in card) return `${card.q} ${card.o.map((o, i) => `Option ${i + 1}: ${o}.`).join(' ')}`;
  if ('quote' in card) return `${card.quote}. Which is it: ${card.categories.join(', ')}?`;
  if ('directive' in card) return `Rewrite as ${card.task}: ${card.directive}`;
  return cardPrompt(card);
}
