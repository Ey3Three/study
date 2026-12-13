// Map rebuild: from memory, put each keyword in its group and draw the links,
// then compare with your reference map, run the GRINDE check, and grade yourself.
import { useMemo, useState } from 'react';
import { GRINDE, scoreMap, type AttemptEdge, type MapScore, type Placement } from '../core/map';
import { shuffle } from '../core/queue';
import { safeUrl, type Grade, type MapCard as MapCardT, type MapKeyword } from '../core/types';
import { InfoLine, SourceLink, XpBadge, type CardProps, YourWords } from './shared';

const GRADES: { grade: Grade; label: string; hint: string }[] = [
  { grade: 1, label: 'Again', hint: 'lost the shape' },
  { grade: 2, label: 'Hard', hint: 'big gaps' },
  { grade: 3, label: 'Good', hint: 'mostly there' },
  { grade: 4, label: 'Easy', hint: 'whole map' },
];
const ALONE = '__alone';

type Step = 'group' | 'link' | 'compare';

export function MapCard({ item, mode, onGrade, onNext }: CardProps) {
  const card = item.card as MapCardT;
  const [step, setStep] = useState<Step>('group');
  const [placement, setPlacement] = useState<Placement>({});
  const [edges, setEdges] = useState<AttemptEdge[]>([]);
  const [grinde, setGrinde] = useState<Set<string>>(new Set());
  const [graded, setGraded] = useState<Grade | null>(null);
  const [xp, setXp] = useState<number | null>(null);
  const score = useMemo(() => (step === 'compare' ? scoreMap(card, { placement, edges }) : null), [step, card, placement, edges]);

  async function grade(g: Grade) {
    if (graded) return;
    setGraded(g);
    setXp(await onGrade(g, JSON.stringify({ placement, edges, grinde: [...grinde] })));
  }

  return (
    <div className="card map-card">
      <div className="tag">{item.deck.title} · map rebuild{card.info ? ` · ${card.info}` : ''}{item.isNew ? ' · new' : ''}</div>
      <p className="prompt">{card.title}</p>
      <ol className="steps small" aria-label="Steps">
        {(['group', 'link', 'compare'] as Step[]).map((s, i) => (
          <li key={s} aria-current={step === s ? 'step' : undefined}>{i + 1}. {s === 'group' ? 'Group' : s === 'link' ? 'Link' : 'Compare'}</li>
        ))}
      </ol>

      {step === 'group' && <GroupStep card={card} placement={placement} setPlacement={setPlacement} onDone={() => setStep('link')} />}
      {step === 'link' && <LinkStep card={card} edges={edges} setEdges={setEdges} onBack={() => setStep('group')} onDone={() => setStep('compare')} />}
      {step === 'compare' && score && (
        <>
          <Compare card={card} placement={placement} score={score} />
          <SourceLink url={safeUrl(card.source_url) ?? safeUrl(item.deck.source_url)} drive={card.drive_url} cite={card.cite} />
          <YourWords mine={card.mine} notionUrl={card.notion_url} />
          <InfoLine info={card.info} />

          <h3 style={{ marginTop: 18 }}>GRINDE check</h3>
          <p className="muted small" style={{ margin: '2px 0 8px' }}>Tick what your rebuild did.</p>
          <ul className="list grinde">
            {GRINDE.map((g) => (
              <li key={g.id}>
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={grinde.has(g.id)}
                    disabled={!!graded}
                    onChange={(e) => {
                      const next = new Set(grinde);
                      if (e.target.checked) next.add(g.id);
                      else next.delete(g.id);
                      setGrinde(next);
                    }}
                  />
                  <span><b>{g.label}</b>{g.check !== g.label && <span className="muted">: {g.check}</span>}</span>
                </label>
              </li>
            ))}
          </ul>

          {!graded ? (
            <div className="grades" role="group" aria-label="How well did you rebuild it?">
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
          {graded && (
            <button className="btn primary block" style={{ marginTop: 16 }} onClick={onNext} autoFocus>Continue</button>
          )}
        </>
      )}
    </div>
  );
}

/** Keyword names, with a number added when two keywords share the same words. */
function useNames(card: MapCardT) {
  return useMemo(() => {
    const names = new Map<string, string>();
    for (const k of card.keywords) {
      const same = card.keywords.filter((x) => x.l === k.l);
      names.set(k.id, same.length > 1 ? `${k.l} (${same.indexOf(k) + 1})` : k.l);
    }
    return names;
  }, [card]);
}

function GroupStep({ card, placement, setPlacement, onDone }: { card: MapCardT; placement: Placement; setPlacement: (p: Placement) => void; onDone: () => void }) {
  const names = useNames(card);
  const order = useMemo(() => shuffle(card.keywords.map((k) => k.id)), [card]);
  const [picked, setPicked] = useState<string | null>(null);
  const tray = order.filter((id) => !(id in placement));
  const buckets = [...card.groups.map((g) => ({ id: g.id, l: g.l })), { id: ALONE, l: 'Stands alone' }];

  function drop(bucket: string) {
    if (!picked) return;
    setPlacement({ ...placement, [picked]: bucket === ALONE ? null : bucket });
    setPicked(null);
  }
  function lift(id: string) {
    const next = { ...placement };
    delete next[id];
    setPlacement(next);
    setPicked(id);
  }
  const inBucket = (b: string) => order.filter((id) => id in placement && (placement[id] ?? ALONE) === b);

  return (
    <>
      <p className="small" style={{ margin: '0 0 8px' }}>
        From memory: tap a keyword, then tap the group it belongs to. Keywords on the backbone stand alone. Tap a placed keyword to move it.
      </p>
      <div className="tray" aria-label="Keywords to place">
        {tray.map((id) => (
          <button key={id} className={`chip ${picked === id ? 'on' : ''}`} aria-pressed={picked === id} onClick={() => setPicked(picked === id ? null : id)}>
            {names.get(id)}
          </button>
        ))}
        {tray.length === 0 && <span className="muted small">All placed.</span>}
      </div>
      <div className="buckets">
        {buckets.map((b) => (
          <div key={b.id} className={`bucket ${picked ? 'ready' : ''}`}>
            <button className="bucket-head" onClick={() => drop(b.id)} disabled={!picked}>
              {b.l}{picked ? <span className="muted small"> · put here</span> : null}
            </button>
            <div className="bucket-items">
              {inBucket(b.id).map((id) => (
                <button key={id} className="chip placed" onClick={() => lift(id)}>{names.get(id)}</button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <button className="btn primary block" style={{ marginTop: 12 }} disabled={tray.length > 0} onClick={onDone}>
        {tray.length > 0 ? `${tray.length} left to place` : 'Next: draw the links'}
      </button>
    </>
  );
}

function LinkStep({ card, edges, setEdges, onBack, onDone }: { card: MapCardT; edges: AttemptEdge[]; setEdges: (e: AttemptEdge[]) => void; onBack: () => void; onDone: () => void }) {
  const names = useNames(card);
  const sorted = useMemo(() => [...card.keywords].sort((a, b) => names.get(a.id)!.localeCompare(names.get(b.id)!)), [card, names]);
  const [f, setF] = useState('');
  const [t, setT] = useState('');
  const [l, setL] = useState('');
  function add() {
    setEdges([...edges, { f, t, ...(l.trim() ? { l: l.trim() } : {}) }]);
    setT('');
    setL('');
  }
  const options = (
    <>
      <option value="">Choose…</option>
      {sorted.map((k) => <option key={k.id} value={k.id}>{names.get(k.id)}</option>)}
    </>
  );
  return (
    <>
      <p className="small" style={{ margin: '0 0 8px' }}>
        Draw every link you remember. Say how or why they connect: what causes, feeds or explains what. Arrows point from cause to effect.
      </p>
      <div className="link-form">
        <label className="field"><span>From</span><select value={f} onChange={(e) => setF(e.target.value)}>{options}</select></label>
        <label className="field"><span>To</span><select value={t} onChange={(e) => setT(e.target.value)}>{options}</select></label>
        <label className="field"><span>How or why (optional)</span><input type="text" value={l} onChange={(e) => setL(e.target.value)} /></label>
        <button className="btn" disabled={!f || !t || f === t} onClick={add}>Add link</button>
      </div>
      <ul className="list">
        {edges.map((e, i) => (
          <li key={i} className="deck-head small">
            <span>{names.get(e.f)} → {names.get(e.t)}{e.l ? <span className="muted">: {e.l}</span> : null}</span>
            <button className="btn quiet small" style={{ minHeight: 32 }} aria-label="Remove link" onClick={() => setEdges(edges.filter((_, j) => j !== i))}>Remove</button>
          </li>
        ))}
        {edges.length === 0 && <li className="muted small">No links yet.</li>}
      </ul>
      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn quiet" onClick={onBack}>← Groups</button>
        <button className="btn primary" style={{ flex: 1 }} onClick={onDone}>Compare with my map</button>
      </div>
    </>
  );
}

const boxSize = (k: { l: string; s?: string }) => ({ w: Math.max(k.l.length * 8.2, (k.s ?? '').length * 6.6, 40) + 28, h: k.s ? 50 : 36 });

function clip(k: MapKeyword, tx: number, ty: number) {
  const { w, h } = boxSize(k);
  const dx = tx - k.x;
  const dy = ty - k.y;
  if (!dx && !dy) return { x: k.x, y: k.y };
  const s = Math.max(Math.abs(dx) / (w / 2 + 4), Math.abs(dy) / (h / 2 + 4));
  return { x: k.x + dx / s, y: k.y + dy / s };
}

function Compare({ card, placement, score }: { card: MapCardT; placement: Placement; score: MapScore }) {
  const names = useNames(card);
  const kw = (id: string) => card.keywords.find((k) => k.id === id)!;
  const misplaced = new Set(score.misplaced);
  const line = (a: MapKeyword, b: MapKeyword) => {
    const p = clip(a, b.x, b.y);
    const q = clip(b, a.x, a.y);
    return { x1: p.x, y1: p.y, x2: q.x, y2: q.y };
  };
  const groupName = (id: string | null | undefined) => (id ? card.groups.find((g) => g.id === id)?.l : 'Stands alone');

  return (
    <>
      <div className="stats" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
        <div className="stat"><b className="num">{score.groupsRight}/{score.groupsTotal}</b><span>keywords in the right group</span></div>
        <div className="stat"><b className="num">{score.matched}/{card.edges.length}</b><span>links recalled{score.reversed ? `, ${score.reversed} reversed` : ''}</span></div>
      </div>

      <div className="map-wrap">
        <svg viewBox="0 0 1000 840" className="map-svg" role="img" aria-label={`Your map compared with your reference map: ${score.matched} of ${card.edges.length} links recalled`}>
          <defs>
            <marker id="mah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M1 1L9 5L1 9" fill="none" stroke="context-stroke" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </marker>
          </defs>
          {score.edges.map((r, i) => {
            const a = kw(r.ref.f);
            const b = kw(r.ref.t);
            const c = line(a, b);
            return (
              <g key={i} className={`me ${r.status}`}>
                <line {...c} markerEnd={r.ref.k === 'leader' ? undefined : 'url(#mah)'} />
                {r.ref.l && <text x={(c.x1 + c.x2) / 2} y={(c.y1 + c.y2) / 2 - 6} textAnchor="middle">{r.ref.l}</text>}
              </g>
            );
          })}
          {score.extra.map((e, i) => {
            const c = line(kw(e.f), kw(e.t));
            return <g key={`x${i}`} className="me extra"><line {...c} markerEnd="url(#mah)" /></g>;
          })}
          {card.groups.map((g) => (
            <text key={g.id} x={g.x} y={g.y} className="mg" textAnchor="middle" dominantBaseline="central">{g.l}</text>
          ))}
          {card.keywords.map((k) => {
            const { w, h } = boxSize(k);
            return (
              <g key={k.id} className={`mk ${k.core ? 'core' : ''} ${misplaced.has(k.id) ? 'off' : ''}`} transform={`translate(${k.x},${k.y})`}>
                <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={k.core ? 10 : 6} />
                <text className="l" textAnchor="middle" y={k.s ? -6 : 0} dominantBaseline="central">{k.l}</text>
                {k.s && <text className="s" textAnchor="middle" y={12} dominantBaseline="central">{k.s}</text>}
              </g>
            );
          })}
        </svg>
      </div>
      <p className="muted small" style={{ margin: '6px 0 0' }}>Scroll sideways to see the whole map.</p>
      <div className="map-legend small muted">
        <span className="lg matched">Recalled</span>
        <span className="lg missed">Missed</span>
        <span className="lg extra">Yours, not on the map</span>
        <span className="lg off">Wrong group</span>
      </div>

      {score.misplaced.length > 0 && (
        <details className="small" style={{ marginTop: 8 }}>
          <summary>Wrong group ({score.misplaced.length})</summary>
          <ul className="list">
            {score.misplaced.map((id) => (
              <li key={id}>{names.get(id)}: you put <b>{groupName(placement[id])}</b>, your map has <b>{groupName(card.groups.find((g) => g.members.includes(id))?.id ?? null)}</b></li>
            ))}
          </ul>
        </details>
      )}
      {score.edges.some((e) => e.status === 'missed') && (
        <details className="small" open>
          <summary>Missed links ({card.edges.length - score.matched})</summary>
          <ul className="list">
            {score.edges.filter((e) => e.status === 'missed').map((e, i) => (
              <li key={i}>{names.get(e.ref.f)} → {names.get(e.ref.t)}{e.ref.l ? <span className="muted">: {e.ref.l}</span> : null}</li>
            ))}
          </ul>
        </details>
      )}
      {score.extra.length > 0 && (
        <details className="small">
          <summary>Your links that aren't on the map ({score.extra.length})</summary>
          <p className="muted" style={{ margin: '4px 0' }}>Not wrong by definition. If one holds up, add it to your map in Notion.</p>
          <ul className="list">
            {score.extra.map((e, i) => <li key={i}>{names.get(e.f)} → {names.get(e.t)}{e.l ? <span className="muted">: {e.l}</span> : null}</li>)}
          </ul>
        </details>
      )}
    </>
  );
}
