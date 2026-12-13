// The weekly review. Four short lists: go deeper, ready to upgrade, consolidate, preview.
// Nothing here writes study content for you: the app only picks the cards; you decide what to do with each.
import { useState } from 'react';
import { Hook, SourceLink, sourceWhere } from '../cards/shared';
import type { QueueItem } from '../core/queue';
import { cardAnswer, cardKey, cardPrompt, safeUrl, type Deck } from '../core/types';
import type { ConceptInfo } from '../core/mastery';
import type { WeeklyItem } from '../core/weekly';
import { useApp } from '../state';
import { BrainDump } from './BrainDump';
import { UserCardForm } from './UserCardForm';

type StartFn = (items: QueueItem[], title: string, mode: 'practice') => void;

export function Weekly({ onBack, onStart }: { onBack: () => void; onStart: StartFn }) {
  const { weekly, plan } = useApp();
  const w = plan.week;
  const { deeper, upgrade, consolidate, preview } = weekly;
  // Hold a just-saved brain dump on screen so its missed-cards result and mirror prompt stay visible until Done.
  const [held, setHeld] = useState<{ deck: Deck; info: ConceptInfo }[]>([]);
  const consolidateKeys = new Set(consolidate.map((c) => `${c.deck.id}/${c.info.id}`));
  const consolidateList = [
    ...consolidate,
    ...held.filter((h) => !consolidateKeys.has(`${h.deck.id}/${h.info.id}`)),
  ];
  const empty = !deeper.length && !upgrade.length && !consolidateList.length && !preview.length;

  return (
    <div className="screen">
      <button className="btn quiet" style={{ paddingLeft: 0 }} onClick={onBack}>← Today</button>
      <h1>Weekly review</h1>
      <p className="muted small" style={{ margin: '4px 0 0' }}>
        Pairs with your Sunday i3 Weekly Review. Work through each list; anything you handle drops off until something changes.
      </p>

      <div className="panel accent" style={{ marginTop: 16 }}>
        <h3>This week's scorecard</h3>
        <div className="stats" style={{ margin: '8px 0 0' }}>
          <div className="stat"><b className="num">{w.daysMet}/{w.daysSoFar}</b><span>days minimum met</span></div>
          <div className="stat"><b className="num">{w.dumps}</b><span>brain dumps ({w.integrated} connected)</span></div>
          <div className="stat"><b className="num">{w.handled}</b><span>review cards handled</span></div>
        </div>
        {w.focus.length > 0 ? (
          <ul className="small" style={{ margin: '10px 0 0', paddingLeft: 18 }}>
            {w.focus.map((f) => (
              <li key={`${f.deck.id}/${f.label}`}><b>{f.label}</b>: {f.stage}{f.why ? `. Why: ${f.why}` : ''}</li>
            ))}
          </ul>
        ) : <p className="small" style={{ margin: '10px 0 0' }}>No focus concept set.</p>}
        <p style={{ margin: '10px 0 0' }}><b>Keep or change your focus?</b> <span className="muted small">Change it on the concept's page in Decks.</span></p>
      </div>

      {empty && <div className="panel" style={{ marginTop: 16 }}><p style={{ margin: 0 }}>Nothing to review this week.</p></div>}

      {deeper.length > 0 && (
        <>
          <h2>Go deeper <span className="pill num">{deeper.length}</span></h2>
          <p className="muted small">Missed 3 times in a row. A card that keeps slipping usually needs a better hook, a split, or a rewrite in your notes, not more repetition.</p>
          {deeper.map((i) => <DeeperItem key={cardKey(i.deck.id, i.card.id)} item={i} />)}
        </>
      )}

      {upgrade.length > 0 && (
        <>
          <h2>Ready to upgrade <span className="pill num">{upgrade.length}</span></h2>
          <p className="muted small">Recalled 3 times in a row. Write a harder card that uses it: compare it, predict with it, or say what breaks without it.</p>
          {upgrade.map((i) => <UpgradeItem key={cardKey(i.deck.id, i.card.id)} item={i} />)}
        </>
      )}

      {consolidateList.length > 0 && (
        <>
          <h2>Consolidate</h2>
          <p className="muted small">Concepts you reviewed this week with no brain dump since Monday.</p>
          {consolidateList.map(({ deck, info }) => {
            const key = `${deck.id}/${info.id}`;
            return (
              <div key={key}>
                <h3 style={{ margin: '12px 0 8px' }}>{info.label} <span className="muted small">{deck.title}</span></h3>
                <BrainDump
                  deck={deck}
                  info={info}
                  onStart={onStart}
                  onSaved={() => setHeld((h) => (h.some((x) => `${x.deck.id}/${x.info.id}` === key) ? h : [...h, { deck, info }]))}
                  onDone={() => setHeld((h) => h.filter((x) => `${x.deck.id}/${x.info.id}` !== key))}
                />
              </div>
            );
          })}
        </>
      )}

      {preview.length > 0 && (
        <>
          <h2>Preview</h2>
          <p className="muted small">Next up in each deck. Skim it now so it isn't new when you study it.</p>
          {preview.map(({ deck, info }) => <PreviewItem key={`${deck.id}/${info.id}`} deck={deck} info={info} />)}
        </>
      )}
    </div>
  );
}

function ItemHead({ item }: { item: WeeklyItem }) {
  return (
    <>
      <div className="tag">{item.deck.title}</div>
      <p style={{ margin: '4px 0' }}>{cardPrompt(item.card)}</p>
      <div className="answer small-answer">{cardAnswer(item.card)}</div>
      <SourceLink url={safeUrl(item.card.source_url) ?? safeUrl(item.deck.source_url)} drive={item.card.drive_url} cite={item.card.cite} />
    </>
  );
}

function DeeperItem({ item }: { item: WeeklyItem }) {
  const { mark } = useApp();
  const done = () => mark({ mark: 'weekly', on: true, deckId: item.deck.id, target: item.card.id });
  return (
    <div className="panel">
      <ItemHead item={item} />
      <Hook deckId={item.deck.id} cardId={item.card.id} />
      <div className="row" style={{ marginTop: 8 }}>
        <button className="btn" onClick={done}>Handled</button>
        <button className="btn quiet" onClick={() => mark({ mark: 'suspended', on: true, deckId: item.deck.id, target: item.card.id })}>Let it go (suspend)</button>
      </div>
    </div>
  );
}

function UpgradeItem({ item }: { item: WeeklyItem }) {
  const { mark } = useApp();
  const [writing, setWriting] = useState(false);
  const done = () => mark({ mark: 'weekly', on: true, deckId: item.deck.id, target: item.card.id });
  return (
    <div className="panel">
      <ItemHead item={item} />
      {writing ? (
        <div style={{ marginTop: 12 }}>
          <UserCardForm
            from={[cardKey(item.deck.id, item.card.id)]}
            hint="In your own words. It goes into Your cards and joins your reviews."
            onDone={(saved) => { setWriting(false); if (saved) done(); }}
          />
        </div>
      ) : (
        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn primary" onClick={() => setWriting(true)}>Write a harder card</button>
          <button className="btn quiet" onClick={done}>Keep as is</button>
        </div>
      )}
    </div>
  );
}

function PreviewItem({ deck, info }: { deck: WeeklyItem['deck']; info: ConceptInfo }) {
  const source = info.cards.map((c) => safeUrl(c.source_url)).find(Boolean) ?? safeUrl(deck.source_url);
  return (
    <div className="panel">
      <div className="tag">{deck.title}</div>
      <h3 style={{ margin: '4px 0' }}>{info.label}</h3>
      <p className="muted small" style={{ margin: 0 }}>{info.cards.length} {info.cards.length === 1 ? 'card' : 'cards'} waiting. Study it from Decks when you're ready.</p>
      {source && <p className="small" style={{ margin: '8px 0 0' }}><a href={source} target="_blank" rel="noreferrer">Skim your notes {sourceWhere(source)}</a></p>}
    </div>
  );
}
