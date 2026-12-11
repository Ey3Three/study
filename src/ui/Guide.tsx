// Your guide: a pixel sprite of your avatar on Today, with a game-style dialog box.
// His pose follows the day; tap him and he flows through every pose.
import { useEffect, useState, type ReactNode } from 'react';

/** Frames in public/guide-sprites.png, left to right (96 × 72 each). */
export const POSES = ['warrior', 'tree', 'downdog', 'seated', 'twist'] as const;
export type Pose = (typeof POSES)[number];

const FRAME_W = 96;
const FRAME_H = 72;
const SCALE = 2;
const FLOW_MS = 650;

export function GuideSprite({ pose, flowing }: { pose: Pose; flowing: boolean }) {
  const [shown, setShown] = useState<Pose>(pose);
  const [swap, setSwap] = useState(0);

  useEffect(() => setShown(pose), [pose]);

  useEffect(() => {
    if (!flowing) return;
    let i = POSES.indexOf(shown);
    const t = setInterval(() => {
      i = (i + 1) % POSES.length;
      setShown(POSES[i]);
      setSwap((n) => n + 1);
    }, FLOW_MS);
    return () => clearInterval(t);
  }, [flowing]); // eslint-disable-line react-hooks/exhaustive-deps

  const frame = POSES.indexOf(shown);
  return (
    <div className="guide-stage" style={{ height: FRAME_H * SCALE + 10 }}>
      <div
        key={swap}
        className="guide-sprite"
        role="img"
        aria-label={`Your guide in ${LABELS[shown]}`}
        style={{
          width: FRAME_W * SCALE,
          height: FRAME_H * SCALE,
          backgroundImage: `url(${import.meta.env.BASE_URL}guide-sprites.png)`,
          backgroundSize: `${FRAME_W * POSES.length * SCALE}px ${FRAME_H * SCALE}px`,
          backgroundPosition: `-${frame * FRAME_W * SCALE}px 0`,
        }}
      />
      <div className="guide-floor" />
    </div>
  );
}

const LABELS: Record<Pose, string> = {
  warrior: 'Warrior 2',
  tree: 'Tree pose',
  downdog: 'Downward Dog',
  seated: 'a seated pose',
  twist: 'a seated twist',
};

/** The guide with a dialog box under him. Tap him to see him flow through every pose. */
export function Guide({ pose, children }: { pose: Pose; children: ReactNode }) {
  const [flowing, setFlowing] = useState(false);
  useEffect(() => {
    if (!flowing) return;
    const t = setTimeout(() => setFlowing(false), FLOW_MS * POSES.length + 50);
    return () => clearTimeout(t);
  }, [flowing]);
  return (
    <div className="guide">
      <button className="guide-avatar" onClick={() => setFlowing(true)} aria-label="Watch your guide flow through his poses">
        <GuideSprite pose={pose} flowing={flowing} />
      </button>
      <div className="dialog">{children}</div>
    </div>
  );
}
