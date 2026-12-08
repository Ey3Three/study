// Shared by the Notion pull and the Speech screen: turns raw Cue Bank text into practice prompts.

export interface SpeechPose { name: string; sanskrit?: string; family?: string }
export interface SpeechSprint { title: string; focus: string; rehearsal: string; audit: string }
export interface SpeechData {
  updated: string;
  sprint: SpeechSprint;
  cues: string[];
  poses: SpeechPose[];
  sources: { cueBank: string; poseBank: string; track3: string };
}

const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();

// A cue is usable as a drill prompt when it is a whole line: no template brackets, no "insert" notes.
export function cleanCues(raw: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const r of raw) {
    const c = r.replace(/\s+/g, ' ').trim().replace(/^["“]|["”]$/g, '').replace(/[,;]$/, '');
    if (c.length < 8 || c.length > 170) continue;
    if (/[[\]_]|\binsert\b|\.\.\.\s*\(/i.test(c)) continue;
    const k = key(c);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(c);
  }
  return out;
}

// Pulls every quoted, italic stretch out of a block's rich text, the way cues are written in the Cue Bank.
export function quotedItalics(richText: { plain_text: string; annotations?: { italic?: boolean } }[]): string[] {
  const italic = richText.map((t) => (t.annotations?.italic ? t.plain_text : '\u0000')).join('');
  const out: string[] = [];
  for (const m of italic.matchAll(/["“]([^"”\u0000]+)["”]/g)) out.push(m[1]);
  return out;
}

export const FILLERS = ['Okay', 'Alright', 'So', 'Now', 'Good', 'Like', 'Um / uh'] as const;
