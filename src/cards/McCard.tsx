// Multiple choice. Options are shuffled each time so you learn the answer, not its position.
import { useMemo, useState } from 'react';
import { shuffle } from '../core/queue';
import { safeUrl, type McCard as Mc } from '../core/types';
import { IconCheck, IconCross } from '../ui/icons';
import { Hook, InfoLine, SourceLink, Stamp, XpBadge, type CardProps, YourWords } from './shared';

export function McCard({ item, mode, onGrade, onNext }: CardProps) {
  const card = item.card as Mc;
  const order = useMemo(() => shuffle(card.o.map((_, i) => i)), [card]);
  const [picked, setPicked] = useState<number | null>(null);
  const [xp, setXp] = useState<number | null>(null);
  const answered = picked !== null;
  const right = picked === card.c;

  async function pick(i: number) {
    if (answered) return;
    setPicked(i);
    setXp(await onGrade(i === card.c ? 3 : 1));
  }

  return (
    <div className="card">
      <div className="tag">{item.deck.title}{card.info ? ` · ${card.info}` : ''}{item.isNew ? ' · new' : ''}</div>
      <p className="prompt">{card.q}</p>
      <div className="options" role="group" aria-label="Options">
        {order.map((i) => {
          const cls = !answered ? '' : i === card.c ? 'right' : i === picked ? 'wrong' : 'dim';
          return (
            <button key={i} className={`option ${cls}`} disabled={answered} onClick={() => pick(i)}>
              {card.o[i]}
            </button>
          );
        })}
      </div>

      {answered && <Stamp right={right} />}
      {answered && (
        <div className={`feedback ${right ? 'right animate' : 'wrong'}`} role="status">
          <div className="verdict">
            {right ? <IconCheck /> : <IconCross />}
            <span>{right ? (card.ok ?? 'Right.') : (card.no ?? 'Not quite.')}</span>
            <span style={{ marginLeft: 'auto' }}><XpBadge xp={xp} mode={mode} /></span>
          </div>
          {!right && <p><b>Answer:</b> {card.o[card.c]}</p>}
          {card.x && <p>{card.x}</p>}
          <SourceLink url={safeUrl(card.source_url) ?? safeUrl(item.deck.source_url)} drive={card.drive_url} cite={card.cite} />
          <YourWords mine={card.mine} notionUrl={card.notion_url} />
          <InfoLine info={card.info} />
        </div>
      )}
      {answered && (
        <Hook deckId={item.deck.id} cardId={item.card.id} />
      )}

      {answered && (
        <button className="btn primary block" style={{ marginTop: 16 }} onClick={onNext} autoFocus>
          Continue
        </button>
      )}
    </div>
  );
}
