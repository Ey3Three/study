// Small line icons, drawn with the current text color.
const base = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export const IconToday = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" {...base}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
);
export const IconDecks = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" {...base}><rect x="4" y="6" width="13" height="15" rx="2" /><path d="M8 3h10a2 2 0 0 1 2 2v12" /></svg>
);
export const IconProgress = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" {...base}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>
);
export const IconSettings = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" {...base}><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" /></svg>
);
export const IconCheck = () => (
  <svg className="check" viewBox="0 0 24 24" aria-hidden="true" {...base} strokeWidth={2.2}><circle cx="12" cy="12" r="10" /><path d="m7.5 12.5 3 3 6-6.5" /></svg>
);
export const IconCross = () => (
  <svg className="check" viewBox="0 0 24 24" aria-hidden="true" {...base} strokeWidth={2.2}><circle cx="12" cy="12" r="10" /><path d="m9 9 6 6M15 9l-6 6" /></svg>
);
export const IconSpeech = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" {...base}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3M8 21h8" /></svg>
);
