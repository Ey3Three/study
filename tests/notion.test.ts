import { describe, expect, it } from 'vitest';
import mi from '../decks/mi.json';
import shoulder from '../decks/shoulder.json';
import config from '../notion.config.json';
import { cardToRow, pageCardId, rowsToDecks, type NotionConfig, type Row } from '../src/core/notionRows';

const cfg = config as NotionConfig;
const decks = [mi, shoulder] as any[];
// A pulled card keeps the link to its own row; rebuild the row's page id from it so the round trip stays exact.
const pageIdOf = (c: any): string | undefined => {
  const hex = c.notion_url?.split('/p/')[1];
  return hex ? `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}` : undefined;
};
const allRows = (): Row[] =>
  decks.flatMap((d) => {
    const dc = cfg.decks.find((x) => x.id === d.id)!;
    return d.cards.map((c: any, i: number) => ({ ...cardToRow(c, dc, i + 1), pageId: pageIdOf(c) ?? `page-${d.id}-${i}` }));
  });

describe('Notion rows', () => {
  it('rebuild today\'s decks exactly: cards → rows → cards', () => {
    const { decks: pulled, warnings } = rowsToDecks(allRows(), cfg);
    expect(warnings).toEqual([]);
    expect(pulled.find((d) => d.id === 'mi')).toEqual(mi);
    expect(pulled.find((d) => d.id === 'shoulder')).toEqual(shoulder);
  });

  it('keeps cards in Order, leaves out Paused rows, and gives a new row an id from its page', () => {
    const rows = allRows().filter((r) => r.deck === 'Shoulder anatomy').slice(0, 3);
    rows[0].order = 99;
    rows[1].status = 'Paused';
    rows[2].cardId = '';
    rows[2].pageId = '1234abcd-5678-90ab-cdef-1234567890ab';
    const deck = rowsToDecks(rows, cfg).decks.find((d) => d.id === 'shoulder');
    expect(deck.cards.map((c: any) => c.id)).toEqual(['n-567890ab', 'sh-001']);
  });

  it('marks empty required fields GAP and warns about new concepts', () => {
    const row = { ...allRows().find((r) => r.cardId === 'sh-001')!, answer: '', concept: 'Brand new idea' };
    const { decks: pulled, warnings } = rowsToDecks([row], cfg);
    const card = pulled.find((d) => d.id === 'shoulder').cards[0];
    expect(card.back).toBe('GAP');
    expect(card.concept).toBe('brand-new-idea');
    expect(warnings.join('\n')).toMatch(/Brand new idea/);
  });

  it('does not add an empty-id concept when the concept name has no ASCII letters or digits', () => {
    const row = { ...allRows().find((r) => r.cardId === 'sh-001')!, concept: '🔥 ☆☆☆' };
    const { decks: pulled, warnings } = rowsToDecks([row], cfg);
    const pulledDeck = pulled.find((d) => d.id === 'shoulder');
    expect(pulledDeck.concepts.some((c: any) => c.id === '')).toBe(false);
    expect(pulledDeck.cards[0].concept).toBeUndefined();
    expect(warnings.join('\n')).toMatch(/🔥 ☆☆☆/);
  });

  it('carries the Drive source and how you cite it, both ways', () => {
    const row = {
      ...allRows().find((r) => r.cardId === 'sh-001')!,
      driveSource: 'https://docs.google.com/document/d/abc',
      citedAs: 'Jason Module 3, rotator cuff',
    };
    const dc = cfg.decks.find((d) => d.id === 'shoulder')!;
    const card = rowsToDecks([row], cfg).decks.find((d) => d.id === 'shoulder').cards[0];
    expect(card.drive_url).toBe('https://docs.google.com/document/d/abc');
    expect(card.cite).toBe('Jason Module 3, rotator cuff');
    const back = cardToRow(card, dc, 1);
    expect(back.driveSource).toBe(row.driveSource);
    expect(back.citedAs).toBe(row.citedAs);
  });

  it('carries your words both ways and links each card to its own row', () => {
    const row = {
      ...allRows().find((r) => r.cardId === 'sh-001')!,
      pageId: '1234abcd-5678-90ab-cdef-1234567890ab',
      inMyWords: 'Four joints: three true ones and the scapula sliding on the ribs.',
    };
    const dc = cfg.decks.find((d) => d.id === 'shoulder')!;
    const card = rowsToDecks([row], cfg).decks.find((d) => d.id === 'shoulder').cards[0];
    expect(card.mine).toBe(row.inMyWords);
    expect(card.notion_url).toBe('https://app.notion.com/p/1234abcd567890abcdef1234567890ab');
    expect(cardToRow(card, dc, 1).inMyWords).toBe(row.inMyWords);
  });

  it('round-trips PACER infoType between Notion rows and cards', () => {
    const dc = cfg.decks.find((d) => d.id === 'shoulder')!;
    const base = allRows().find((r) => r.cardId === 'sh-001')!;
    for (const [notionVal, expected] of [
      ['Procedural', 'procedural'],
      [' analogous ', 'analogous'],
      ['Conceptual', 'conceptual'],
      ['Evidence', 'evidence'],
      ['Reference', 'reference'],
    ] as const) {
      const card = rowsToDecks([{ ...base, infoType: notionVal }], cfg).decks.find((d) => d.id === 'shoulder').cards[0];
      expect(card.info).toBe(expected);
      expect(cardToRow(card, dc, 1).infoType).toBe(expected[0].toUpperCase() + expected.slice(1));
    }
    const invalid = rowsToDecks([{ ...base, infoType: 'Unknown' }], cfg).decks.find((d) => d.id === 'shoulder').cards[0];
    expect(invalid.info).toBeUndefined();
    expect(cardToRow(invalid, dc, 1).infoType).toBe('');
  });
});

describe('pageCardId', () => {
  it('gives different ids to pages whose ids start the same', () => {
    const a = pageCardId('42fda0eb-6b0e-813c-b962-f87c9f678dde');
    const b = pageCardId('42fda0eb-6b0e-81f4-af70-e9b28f750148');
    expect(a).toBe('n-9f678dde');
    expect(a).not.toBe(b);
  });
});
