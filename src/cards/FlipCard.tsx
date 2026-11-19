// Flip card: recall the answer, reveal it, then grade yourself honestly.
import { useState } from 'react';
import type { FlipCard as Flip, Grade } from '../core/types';
import { SourceLink, XpBadge, type CardProps } from './shared';

const GRADES: { grade: Grade; label: string; hint: string }[] = [
  { grade: 1, label: 'Again', hint: "didn't recall" },
  { grade: 2, label: 'Hard', hint: 'with effort' },
  { grade: 3, label: 'Good', hint: 'recalled' },
  { grade: 4, label: 'Easy', hint: 'instantly' },
];

export function FlipCard({ item, mode, onGrade, onNext }: CardProps) {
  const card = item.card as Flip;
  const [shown, setShown] = useState(false);
  const [graded, setGraded] = useState<Grade | null>(null);
  const [xp, setXp] = useState<number | null>(null);

  async function grade(g: Grade) {
    if (graded) return;
    setGraded(g);
    setXp(await onGrade(g));
  }

  return (
    <div className="card">
      <div className="tag">{item.deck.title}{item.isNew ? ' · new' : ''}</div>
      <p className="prompt">{card.front}</p>

      {!shown && (
        <button className="btn primary block" onClick={() => setShown(true)} autoFocus>
          Show answer
        </button>
      )}

      {shown && (
        <>
          <div className="answer">{card.back}</div>
          {card.x && <p>{card.x}</p>}
          <SourceLink url={card.source_url ?? item.deck.source_url} />

          {!graded ? (
            <div className="grades" role="group" aria-label="How well did you recall it?">
              {GRADES.map((g) => (
                <button key={g.grade} className={`btn ${g.grade === 1 ? 'again' : ''}`} onClick={() => grade(g.grade)}>
                  {g.label}
                  <small>{g.hint}</small>
                </button>
              ))}
            </div>
          ) : (
            <div className={`feedback ${graded > 1 ? 'right animate' : 'wrong'}`} role="status">
              <div className="verdict">
                <span>{GRADES[graded - 1].label}</span>
                <span style={{ marginLeft: 'auto' }}><XpBadge xp={xp} mode={mode} /></span>
              </div>
            </div>
          )}
        </>
      )}

      {graded && (
        <button className="btn primary block" style={{ marginTop: 16 }} onClick={onNext} autoFocus>
          Continue
        </button>
      )}
    </div>
  );
}
