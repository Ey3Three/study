// Pulls the Notion "Study Cards" database into decks/*.json.
// Run with: NOTION_TOKEN=... npm run notion:pull            (writes changed decks)
//           NOTION_TOKEN=... npm run notion:pull -- --dry-run (only reports)
// The token is a Notion internal integration secret with read access, connected to the database.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { rowsToDecks, type NotionConfig, type Row } from '../src/core/notionRows.ts';
import { validateDeck } from '../src/core/validate.ts';

const root = join(import.meta.dirname, '..');
const dryRun = process.argv.includes('--dry-run');
const token = process.env.NOTION_TOKEN;
if (!token) {
  console.error('NOTION_TOKEN is not set. See the README, "Edit cards in Notion".');
  process.exit(1);
}
const config: NotionConfig = JSON.parse(readFileSync(join(root, 'notion.config.json'), 'utf8'));

async function api(path: string, body?: unknown): Promise<any> {
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(`https://api.notion.com/v1/${path}`, {
        method: body ? 'POST' : 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          'Notion-Version': '2022-06-28',
          'Content-Type': 'application/json',
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(30_000),
      });
    } catch (err) {
      if (attempt < 5) {
        await new Promise((r) => setTimeout(r, 1000 * Math.min(16, 2 ** attempt)));
        continue;
      }
      throw err;
    }
    if (res.status === 429 && attempt < 5) {
      const waitSec = Math.max(1, Number(res.headers.get('retry-after')) || 1);
      await new Promise((r) => setTimeout(r, 1000 * waitSec));
      continue;
    }
    if (res.status >= 500 && attempt < 5) {
      await new Promise((r) => setTimeout(r, 1000 * Math.min(16, 2 ** attempt)));
      continue;
    }
    if (!res.ok) throw new Error(`Notion ${res.status} on ${path}: ${await res.text()}`);
    return res.json();
  }
}

const text = (p: any): string => {
  if (!p) return '';
  switch (p.type) {
    case 'title':
      return p.title.map((t: any) => t.plain_text).join('');
    case 'rich_text':
      return p.rich_text.map((t: any) => t.plain_text).join('');
    case 'select':
      return p.select?.name ?? '';
    case 'url':
      return p.url ?? '';
    default:
      return '';
  }
};
const num = (p: any): number | null => (p?.type === 'number' ? p.number : null);

async function pageBody(pageId: string): Promise<string> {
  const parts: string[] = [];
  let cursor: string | undefined;
  do {
    const q = cursor ? `?start_cursor=${cursor}&page_size=100` : '?page_size=100';
    const res = await api(`blocks/${pageId}/children${q}`);
    for (const b of res.results)
      if (b.type === 'code') parts.push(b.code.rich_text.map((t: any) => t.plain_text).join(''));
    cursor = res.has_more ? res.next_cursor : undefined;
  } while (cursor);
  return parts.join('\n');
}

async function fetchRows(): Promise<Row[]> {
  const rows: Row[] = [];
  let cursor: string | undefined;
  do {
    const res = await api(`databases/${config.database_id}/query`, { page_size: 100, start_cursor: cursor });
    for (const page of res.results) {
      const p = page.properties;
      const row: Row = {
        pageId: page.id,
        prompt: text(p['Prompt']),
        cardId: text(p['Card ID']),
        deck: text(p['Deck']),
        type: text(p['Type']),
        concept: text(p['Concept']),
        order: num(p['Order']),
        answer: text(p['Answer']),
        options: text(p['Options']),
        correct: num(p['Correct option']),
        explanation: text(p['Explanation']),
        right: text(p['Right line']),
        wrong: text(p['Wrong line']),
        task: text(p['Task']),
        source: text(p['Source']),
        driveSource: text(p['Drive source']),
        citedAs: text(p['Cited as']),
        inMyWords: text(p['In my words']),
        infoType: text(p['Info type']),
        toConfirm: (p['To confirm']?.multi_select ?? []).map((o: any) => o.name),
        status: text(p['Status']),
      };
      if (row.type === 'Map') row.body = await pageBody(page.id);
      rows.push(row);
    }
    cursor = res.has_more ? res.next_cursor : undefined;
  } while (cursor);
  return rows;
}

const rows = await fetchRows();
console.log(`Read ${rows.length} rows from Notion.`);
const { decks, warnings } = rowsToDecks(rows, config);
for (const w of warnings) console.warn(`  ! ${w}`);

let failed = false;
const seen = new Map<string, string>();
for (const deck of decks) {
  for (const c of deck.cards) {
    if (seen.has(c.id)) {
      console.error(`  ✗ Card ID "${c.id}" is used twice (decks ${seen.get(c.id)} and ${deck.id}).`);
      failed = true;
    }
    seen.set(c.id, deck.id);
  }
  const { errors } = validateDeck(deck, `${deck.id}.json`);
  for (const e of errors) console.error(`  ✗ ${e}`);
  if (errors.length) failed = true;
}
if (failed) {
  console.error('Nothing written: fix the rows above in Notion and pull again.');
  process.exit(1);
}

// Compares content, not key order or formatting, so a pull never rewrites a deck that hasn't changed.
const canon = (v: any): any =>
  Array.isArray(v) ? v.map(canon) : v && typeof v === 'object'
    ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v;

let changed = 0;
for (const deck of decks) {
  const file = join(root, 'decks', `${deck.id}.json`);
  const before = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
  if (JSON.stringify(canon(before)) === JSON.stringify(canon(deck))) {
    console.log(`= ${deck.id}.json: ${deck.cards.length} cards, unchanged`);
    continue;
  }
  changed++;
  console.log(`${dryRun ? '~' : '✓'} ${deck.id}.json: ${deck.cards.length} cards, ${dryRun ? 'would change' : 'updated'}`);
  if (!dryRun) writeFileSync(file, JSON.stringify(deck, null, 2) + '\n');
}
console.log(changed ? `${changed} deck(s) ${dryRun ? 'would change' : 'changed'}.` : 'All decks already match Notion.');

// ---- Flashcards [EB] database (Extended Brain flashcards -> flip deck) ----
// Runs alongside Study Cards so any non-retired card in Flashcards [EB] appears in the Study app.
await pullFlashcardsEb().catch((e) => console.warn(`  ! Flashcards [EB] not refreshed: ${(e as Error).message.split('\n')[0]}`));

async function pullFlashcardsEb() {
  const eb = (config as any).flashcards_eb;
  if (!eb?.database_id) return;
  const cards: any[] = [];
  let cursor: string | undefined;
  do {
    const res = await api(`databases/${eb.database_id}/query`, { page_size: 100, start_cursor: cursor });
    for (const page of res.results) {
      const p = page.properties;
      if (p?.['retire']?.checkbox === true) continue;
      const front = text(p?.['Name']).trim();
      const back = text(p?.['Answer']).trim();
      if (!front || !back) continue;
      cards.push({
        id: `eb-${page.id.replace(/-/g, '').slice(0, 12)}`,
        type: 'flip',
        front,
        back,
        source_url: eb.source_url,
        notion_url: page.url,
      });
    }
    cursor = res.has_more ? res.next_cursor : undefined;
  } while (cursor);

  const deck = {
    id: eb.deck_id,
    title: eb.title,
    version: 1,
    source_url: eb.source_url,
    cards,
  };
  const { errors } = validateDeck(deck, `${deck.id}.json`);
  if (errors.length) {
    for (const e of errors) console.error(`  ✗ ${e}`);
    throw new Error(`Validation failed for ${deck.id}.json`);
  }
  const file = join(root, 'decks', `${deck.id}.json`);
  const before = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
  if (JSON.stringify(canon(before)) === JSON.stringify(canon(deck))) {
    console.log(`= ${deck.id}.json: ${deck.cards.length} cards, unchanged`);
    return;
  }
  console.log(`${dryRun ? '~' : '✓'} ${deck.id}.json: ${deck.cards.length} cards, ${dryRun ? 'would change' : 'updated'}`);
  if (!dryRun) writeFileSync(file, JSON.stringify(deck, null, 2) + '\n');
}

const richOf = (b: any): any[] => b?.[b.type]?.rich_text ?? [];
const plain = (b: any): string => richOf(b).map((t: any) => t.plain_text).join('').trim();

// ---- Speech tab: cues from the Cue Bank, poses from the Pose Bank, the sprint from Track 3. ----
// Runs after the decks. If Notion refuses one of these pages (the integration isn't connected to it),
// the last saved speech/speech.json stays as it is and the decks still go through.
await pullSpeech().catch((e) => console.warn(`  ! Speech tab not refreshed: ${(e as Error).message.split('\n')[0]}`));

async function children(blockId: string): Promise<any[]> {
  const all: any[] = [];
  let cursor: string | undefined;
  do {
    const q = cursor ? `?start_cursor=${cursor}&page_size=100` : '?page_size=100';
    const res = await api(`blocks/${blockId}/children${q}`);
    all.push(...res.results);
    cursor = res.has_more ? res.next_cursor : undefined;
  } while (cursor);
  return all;
}

// Every block under a page, depth first, skipping child pages and databases.
async function walk(blockId: string, out: any[] = []): Promise<any[]> {
  for (const b of await children(blockId)) {
    out.push(b);
    if (b.has_children && b.type !== 'child_page' && b.type !== 'child_database') await walk(b.id, out);
  }
  return out;
}

async function pullSpeech() {
  const { cleanCues, quotedItalics } = await import('../src/core/speech.ts');
  const ids = (config as any).speech;
  const file = join(root, 'speech', 'speech.json');
  const before = JSON.parse(readFileSync(file, 'utf8'));

  const cueBlocks = await walk(ids.cue_bank_page);
  const cues = cleanCues(cueBlocks.flatMap((b) => quotedItalics(richOf(b))));

  const poses: any[] = [];
  let cursor: string | undefined;
  do {
    const res = await api(`databases/${ids.pose_bank_database}/query`, { page_size: 100, start_cursor: cursor });
    for (const p of res.results) {
      const name = text(p.properties['Pose']);
      if (!name) continue;
      const pose: any = { name };
      const sanskrit = text(p.properties['Sanskrit']);
      const family = text(p.properties['Family']);
      if (sanskrit) pose.sanskrit = sanskrit;
      if (family) pose.family = family;
      poses.push(pose);
    }
    cursor = res.has_more ? res.next_cursor : undefined;
  } while (cursor);
  poses.sort((a, b) => a.name.localeCompare(b.name));

  // The sprint lives in the Track 3 Control Panel callout: a "Sprint · …" line, then The focus / Rehearsal / Audit question.
  let sprint = before.sprint;
  const t3 = await walk(ids.track3_page);
  const start = t3.findIndex((b) => /^Sprint\s*·/.test(plain(b)));
  if (start >= 0) {
    const lines = t3.slice(start + 1, start + 12).map(plain);
    const pick = (label: RegExp) => (lines.find((l) => label.test(l)) ?? '').replace(label, '').trim();
    sprint = {
      title: plain(t3[start]).replace(/^Sprint\s*·\s*/, ''),
      focus: pick(/^The focus:\s*/) || before.sprint.focus,
      rehearsal: pick(/^Rehearsal[^:]*:\s*/) || before.sprint.rehearsal,
      audit: pick(/^Audit question:\s*/i) || before.sprint.audit,
    };
  }

  const next = { ...before, sprint, cues: cues.length ? cues : before.cues, poses: poses.length ? poses : before.poses };
  const same = JSON.stringify({ ...next, updated: '' }) === JSON.stringify({ ...before, updated: '' });
  if (same) { console.log(`= speech.json: ${next.cues.length} cues, ${next.poses.length} poses, unchanged`); return; }
  next.updated = new Date().toISOString().slice(0, 10);
  console.log(`${dryRun ? '~' : '✓'} speech.json: ${next.cues.length} cues, ${next.poses.length} poses, ${dryRun ? 'would change' : 'updated'}`);
  if (!dryRun) writeFileSync(file, JSON.stringify(next, null, 2) + '\n');
}
