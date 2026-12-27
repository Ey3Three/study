// Flip card: commit to an answer, reveal it, then grade yourself honestly.
// Typing a few words or saying it out loud first turns "that looks familiar" into real recall.
import { useEffect, useState } from 'react';
import { useApp } from '../state';
import { safeUrl, type FlipCard as Flip, type Grade } from '../core/types';
import { Hook, InfoLine, SourceLink, Stamp, XpBadge, YourWords, type CardProps } from './shared';

const GRADES: { grade: Grade; label: string; hint: string }[] = [
  { grade: 1, label: 'Again', hint: "didn't recall" },
  { grade: 2, label: 'Hard', hint: 'with effort' },
  { grade: 3, label: 'Good', hint: 'recalled' },
  { grade: 4, label: 'Easy', hint: 'instantly' },
];

export function FlipCard({ item, mode, onGrade, onNext }: CardProps) {
  const card = item.card as Flip;
  const { settings } = useApp();
  const [shown, setShown] = useState(false);
  const [attempt, setAttempt] = useState('');
  const [saidIt, setSaidIt] = useState(false);
  const committed = !settings.commitBeforeReveal || attempt.trim().length > 0 || saidIt;
  const [graded, setGraded] = useState<Grade | null>(null);
  const [xp, setXp] = useState<number | null>(null);
  const mine = card.mine && card.mine.trim() && card.mine.trim() !== 'GAP' ? card.mine.trim() : undefined;

  async function grade(g: Grade) {
    if (graded) return;
    setGraded(g);
    setXp(await onGrade(g));
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.metaKey || e.ctrlKey || e.altKey) return;
      if (!shown && (e.key === ' ' || e.key === 'Enter')) {
        if (!committed) return;
        e.preventDefault();
        setShown(true);
      } else if (shown && !graded && ['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        void grade(Number(e.key) as Grade);
      } else if (graded && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        onNext();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shown, committed, graded, onNext]);

  return (
    <div className="card">
      <div className="tag">{item.deck.title}{card.info ? ` · ${card.info}` : ''}{item.isNew ? ' · new' : ''}</div>
      <p className="prompt">{card.front}</p>

      {!shown && settings.commitBeforeReveal && (
        <div className="commit">
          <label className="field" style={{ marginTop: 0 }}>
            <span>Your answer first</span>
            <textarea
              rows={2}
              value={attempt}
              onChange={(e) => setAttempt(e.target.value)}
              placeholder="A few words is enough"
              autoFocus
            />
          </label>
          <label className="toggle small" style={{ minHeight: 40 }}>
            <span>I said it out loud instead</span>
            <input type="checkbox" checked={saidIt} onChange={(e) => setSaidIt(e.target.checked)} />
          </label>
        </div>
      )}

      {!shown && (
        <button className="btn primary block" onClick={() => setShown(true)} disabled={!committed} autoFocus={!settings.commitBeforeReveal}>
          Show answer
        </button>
      )}

      {shown && (
        <div className="flip-in">
          {attempt.trim() && (
            <div className="attempt">
              <span className="muted small">You said</span>
              <div>{attempt}</div>
            </div>
          )}
          {mine ? (
            <>
              <div className="mine">
                <span className="muted small">In your words</span>
                <div>{mine}</div>
              </div>
              <div className="source-says">
                <span className="muted small">The source says</span>
                <div>{card.back}</div>
              </div>
            </>
          ) : (
            <div className="answer">{card.back}</div>
          )}
          {card.x && <p>{card.x}</p>}
          <SourceLink url={safeUrl(card.source_url) ?? safeUrl(item.deck.source_url)} drive={card.drive_url} cite={card.cite} />
          <YourWords notionUrl={card.notion_url} mine={card.mine} hideText />
          <InfoLine info={card.info} />
          <Hook deckId={item.deck.id} cardId={item.card.id} />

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
        </div>
      )}

      {graded && <Stamp right={graded > 1} />}
      {graded && (
        <button className="btn primary block" style={{ marginTop: 16 }} onClick={onNext} autoFocus>
          Continue
        </button>
      )}
    </div>
  );
}
