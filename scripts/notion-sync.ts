// Syncs Study app progress (study-progress.json Gist) back to Notion Flashcards [EB]:
// 1. Updates again / rookie / ranger / retire checkboxes on reviewed Flashcards [EB] rows.
// 2. Creates new Flashcards [EB] rows for cards written inside the Study app ("Your cards").
// Self-contained so plain `node scripts/notion-sync.ts` runs with zero bundler/extension issues.
// Run with: NOTION_TOKEN=... GIST_TOKEN=... npm run notion:sync [-- --dry-run]
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const dryRun = process.argv.includes('--dry-run');
const NOTION_TOKEN = process.env.NOTION_TOKEN || '';
const GIST_TOKEN = process.env.GIST_TOKEN || '';
const STUDY_FILE = 'study-progress.json';

if (!NOTION_TOKEN || !GIST_TOKEN) {
  console.error('Set NOTION_TOKEN and GIST_TOKEN to run notion:sync.');
  process.exit(1);
}

const config = JSON.parse(readFileSync(join(root, 'notion.config.json'), 'utf8'));
const EB_DB_ID: string = config?.flashcards_eb?.database_id;
const EB_DECK_ID: string = config?.flashcards_eb?.deck_id || 'flashcards-eb';

if (!EB_DB_ID) {
  console.log('No flashcards_eb database configured; skipping.');
  process.exit(0);
}

async function notionApi(path: string, method: 'GET' | 'POST' | 'PATCH' = 'GET', body?: unknown): Promise<any> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`https://api.notion.com/v1/${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${NOTION_TOKEN}`,
        'Notion-Version': '2022-06-28',
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(30_000),
    });
    if (res.status === 429 && attempt < 5) {
      const waitSec = Math.max(1, Number(res.headers.get('retry-after')) || 1);
      await new Promise((r) => setTimeout(r, waitSec * 1000));
      continue;
    }
    if (res.status >= 500 && attempt < 5) {
      await new Promise((r) => setTimeout(r, 1000 * Math.min(16, 2 ** attempt)));
      continue;
    }
    if (!res.ok) throw new Error(`Notion ${res.status} on ${method} ${path}: ${await res.text()}`);
    return res.json();
  }
}

async function ghApi(path: string): Promise<any> {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${GIST_TOKEN}`,
      'X-GitHub-Api-Version': '2022-11-28',
    },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`GitHub ${res.status} on ${path}: ${await res.text()}`);
  return res.json();
}

async function readStudyEvents(): Promise<any[] | null> {
  for (let page = 1; page <= 10; page++) {
    const gists = await ghApi(`/gists?per_page=100&page=${page}`);
    if (!Array.isArray(gists) || !gists.length) return null;
    const hit = gists.find((g: any) => g.files?.[STUDY_FILE]);
    if (hit) {
      const full = await ghApi(`/gists/${hit.id}`);
      const file = full?.files?.[STUDY_FILE];
      if (!file) return null;
      const raw = file.truncated && file.raw_url
        ? await (await fetch(file.raw_url)).text()
        : file.content;
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed?.events) ? parsed.events : [];
    }
  }
  return null;
}

const titleOf = (p: any): string =>
  p?.type === 'title' ? p.title.map((t: any) => t.plain_text).join('').trim() : '';

async function fetchEbPages(): Promise<any[]> {
  const pages: any[] = [];
  let cursor: string | undefined;
  do {
    const res = await notionApi(`databases/${EB_DB_ID}/query`, 'POST', { page_size: 100, start_cursor: cursor });
    pages.push(...res.results);
    cursor = res.has_more ? res.next_cursor : undefined;
  } while (cursor);
  return pages;
}

const events = await readStudyEvents();
if (!events) {
  console.log('No study-progress.json gist found yet (enable Sync in Study app Settings). Nothing to push.');
  process.exit(0);
}

// Chronological replay of study events (self-contained).
const sorted = [...events].sort((a, b) => (a?.ts ?? 0) - (b?.ts ?? 0));
const suspended = new Set<string>();
const lastGrade = new Map<string, number>();
const rightStreak = new Map<string, number>();
const userCards = new Map<string, { cardId: string; front: string; back: string; deleted?: boolean }>();

for (const e of sorted) {
  if (!e || typeof e !== 'object') continue;
  if (e.kind === 'mark' && e.mark === 'suspended' && e.deckId && e.target) {
    const key = `${e.deckId}/${e.target}`;
    if (e.on) suspended.add(key);
    else suspended.delete(key);
  } else if (e.kind === 'card' && e.cardId) {
    if (e.deleted) userCards.delete(e.cardId);
    else userCards.set(e.cardId, { cardId: e.cardId, front: String(e.front ?? ''), back: String(e.back ?? '') });
  } else if (e.kind === undefined && e.deckId && e.cardId && typeof e.grade === 'number') {
    const key = `${e.deckId}/${e.cardId}`;
    lastGrade.set(key, e.grade);
    rightStreak.set(key, e.grade >= 3 ? (rightStreak.get(key) ?? 0) + 1 : 0);
  }
}

const ebPages = await fetchEbPages();
const existingFronts = new Set<string>();
let updated = 0;
let created = 0;

for (const page of ebPages) {
  const front = titleOf(page.properties?.['Name']);
  if (front) existingFronts.add(front.toLowerCase());

  const cleanId = String(page.id).replace(/-/g, '');
  const key = `${EB_DECK_ID}/eb-${cleanId}`;
  const isSusp = suspended.has(key);
  const grade = lastGrade.get(key);
  const streak = rightStreak.get(key) ?? 0;

  if (!isSusp && grade === undefined) continue;

  let desired: { again: boolean; rookie: boolean; ranger: boolean; retire: boolean };
  if (isSusp) {
    desired = { again: false, rookie: false, ranger: false, retire: true };
  } else if (grade === 1) {
    desired = { again: true, rookie: false, ranger: false, retire: false };
  } else if (grade === 2 || streak < 2) {
    desired = { again: false, rookie: true, ranger: false, retire: false };
  } else {
    desired = { again: false, rookie: false, ranger: true, retire: false };
  }

  const cur = {
    again: Boolean(page.properties?.['again']?.checkbox),
    rookie: Boolean(page.properties?.['rookie']?.checkbox),
    ranger: Boolean(page.properties?.['ranger']?.checkbox),
    retire: Boolean(page.properties?.['retire']?.checkbox),
  };

  if (
    cur.again === desired.again &&
    cur.rookie === desired.rookie &&
    cur.ranger === desired.ranger &&
    cur.retire === desired.retire
  ) {
    continue;
  }

  console.log(`${dryRun ? '~' : '✓'} Update Flashcards [EB]: "${front.slice(0, 60)}" -> ${JSON.stringify(desired)}`);
  if (!dryRun) {
    await notionApi(`pages/${page.id}`, 'PATCH', {
      properties: {
        again: { checkbox: desired.again },
        rookie: { checkbox: desired.rookie },
        ranger: { checkbox: desired.ranger },
        retire: { checkbox: desired.retire },
      },
    });
  }
  updated++;
}

// Push new user-created cards ("Your cards") into Flashcards [EB] if not already present.
for (const uc of userCards.values()) {
  const key = `mine/${uc.cardId}`;
  if (suspended.has(key)) continue;
  const front = uc.front.trim();
  const back = uc.back.trim();
  if (!front || !back) continue;
  if (existingFronts.has(front.toLowerCase())) continue;

  console.log(`${dryRun ? '~' : '✓'} Create Flashcards [EB] row from Your cards: "${front.slice(0, 60)}"`);
  if (!dryRun) {
    await notionApi('pages', 'POST', {
      parent: { database_id: EB_DB_ID },
      properties: {
        Name: { title: [{ type: 'text', text: { content: front.slice(0, 2000) } }] },
        Answer: { rich_text: [{ type: 'text', text: { content: back.slice(0, 2000) } }] },
      },
    });
  }
  existingFronts.add(front.toLowerCase());
  created++;
}

console.log(`Done. Read ${events.length} study event(s); updated ${updated} card rating(s), created ${created} new Flashcards [EB] row(s).`);
