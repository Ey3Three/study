// Classify: read a quote from your notes and tap the category it belongs to.
// Categories keep the order from your notes (DARN, then CAT), since the order is part of what you learn.
import { useState } from 'react';
import { safeUrl, type ClassifyCard as Classify } from '../core/types';
import { IconCheck, IconCross } from '../ui/icons';
import { Hook, InfoLine, SourceLink, Stamp, XpBadge, type CardProps, YourWords } from './shared';

export function ClassifyCard({ item, mode, onGrade, onNext }: CardProps) {
  const card = item.card as Classify;
  const [picked, setPicked] = useState<string | null>(null);
  const [xp, setXp] = useState<number | null>(null);
  const answered = picked !== null;
  const right = picked === card.answer;

  async function pick(category: string) {
    if (answered) return;
    setPicked(category);
    setXp(await onGrade(category === card.answer ? 3 : 1));
  }

  return (
    <div className="card">
      <div className="tag">{item.deck.title} · classify{card.info ? ` · ${card.info}` : ''}{item.isNew ? ' · new' : ''}</div>
      <blockquote className="prompt quote">“{card.quote}”</blockquote>
      <div className="options chips" role="group" aria-label="Categories">
        {card.categories.map((c) => {
          const cls = !answered ? '' : c === card.answer ? 'right' : c === picked ? 'wrong' : 'dim';
          return (
            <button key={c} className={`option ${cls}`} disabled={answered} onClick={() => pick(c)}>
              {c}
            </button>
          );
        })}
      </div>

      {answered && <Stamp right={right} />}
      {answered && (
        <div className={`feedback ${right ? 'right animate' : 'wrong'}`} role="status">
          <div className="verdict">
            {right ? <IconCheck /> : <IconCross />}
            <span>{right ? card.answer : `It's ${card.answer}.`}</span>
            <span style={{ marginLeft: 'auto' }}><XpBadge xp={xp} mode={mode} /></span>
          </div>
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
