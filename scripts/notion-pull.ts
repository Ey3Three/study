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
    const res = await fetch(`https://api.notion.com/v1/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        'Notion-Version': '2022-06-28',
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 429 && attempt < 5) {
      await new Promise((r) => setTimeout(r, 1000 * Number(res.headers.get('retry-after') ?? 1)));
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
