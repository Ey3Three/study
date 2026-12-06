// Your guide: a small character on Today who walks you through the day's plan.
import type { ReactNode } from 'react';
import { canSpeak, speak } from './voice';

/** An original figure: a round head over a seated body, legs crossed, in the brand maroon. */
export function GuideFigure({ size = 72 }: { size?: number }) {
  return (
    <svg className="guide-figure" width={size} height={size} viewBox="0 0 80 80" aria-hidden="true">
      <ellipse cx="40" cy="74" rx="24" ry="3" fill="var(--line)" />
      {/* crossed legs */}
      <path d="M14 64c6-8 18-9 26-4 8-5 20-4 26 4-6 6-18 7-26 3-8 4-20 3-26-3z" fill="var(--maroon)" opacity="0.85" />
      {/* body */}
      <path d="M24 62c0-14 7-24 16-24s16 10 16 24z" fill="var(--maroon)" />
      {/* hands resting on knees */}
      <circle cx="21" cy="60" r="4" fill="var(--maroon)" />
      <circle cx="59" cy="60" r="4" fill="var(--maroon)" />
      {/* head */}
      <circle cx="40" cy="24" r="14" fill="var(--maroon)" />
      <circle className="guide-eye" cx="35" cy="23" r="2" fill="var(--paper)" />
      <circle className="guide-eye" cx="45" cy="23" r="2" fill="var(--paper)" />
      <path d="M35 29.5q5 4 10 0" stroke="var(--paper)" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  );
}

/** The guide with a speech bubble. `say` is what the voice reads when you tap it. */
export function Guide({ children, say }: { children: ReactNode; say?: string }) {
  return (
    <div className="guide">
      <button
        className="guide-avatar"
        onClick={() => say && speak(say)}
        aria-label={canSpeak && say ? 'Hear your guide' : 'Your guide'}
        disabled={!canSpeak || !say}
      >
        <GuideFigure />
      </button>
      <div className="guide-bubble">{children}</div>
    </div>
  );
}
