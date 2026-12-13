// Checks a deck file for mistakes. Self-contained so `npm run check-decks` can run it with plain Node.

const KNOWN_TYPES = ['mc', 'flip', 'classify', 'rewrite', 'map'];
const BUILT_TYPES = ['mc', 'flip', 'classify', 'rewrite', 'map'];
const SOURCE_FIELDS = new Set(['source_url', 'drive_url', 'cite', 'to_confirm', 'mine', 'notion_url', 'info']);
/** More items than this in one answer is hard to recall as a unit. */
export const MAX_LIST_ITEMS = 4;

export interface DeckReport {
  errors: string[];
  warnings: string[];
}

const isText = (v: unknown) => typeof v === 'string' && v.trim().length > 0;

export function validateDeck(deck: any, fileName = 'deck'): DeckReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const err = (m: string) => errors.push(`${fileName}: ${m}`);
  const warn = (m: string) => warnings.push(`${fileName}: ${m}`);

  if (!deck || typeof deck !== 'object') return { errors: [`${fileName}: not a JSON object`], warnings };
  if (!isText(deck.id)) err('missing "id"');
  if (!isText(deck.title)) err('missing "title"');
  if (!Array.isArray(deck.cards)) {
    err('"cards" must be a list');
    return { errors, warnings };
  }

  const conceptIds = new Set((deck.concepts ?? []).map((c: any) => c?.id));
  const seen = new Set<string>();
  const prompts = new Map<string, string>();
  let noSource = 0;
  let noDrive = 0;
  const deckSource = isText(deck.source_url) && deck.source_url !== 'GAP';

  deck.cards.forEach((card: any, i: number) => {
    const where = `card ${i + 1}${card?.id ? ` (${card.id})` : ''}`;
    if (!card || typeof card !== 'object') return err(`${where} is not an object`);
    if (!isText(card.id)) err(`${where} needs an "id"`);
    else if (seen.has(card.id)) err(`${where} reuses id "${card.id}"`);
    else seen.add(card.id);

    const type = card.type ?? 'mc';
    if (!KNOWN_TYPES.includes(type)) return err(`${where} has unknown type "${type}"`);
    if (!BUILT_TYPES.includes(type)) warn(`${where} is a "${type}" card, which arrives in a later phase; it is skipped for now`);

    if (type === 'mc') {
      if (!isText(card.q)) err(`${where} needs a question "q"`);
      if (!Array.isArray(card.o) || card.o.length < 2) err(`${where} needs at least two options in "o"`);
      else if (!Number.isInteger(card.c) || card.c < 0 || card.c >= card.o.length)
        err(`${where} has "c" = ${card.c}, which is not an index into its ${card.o.length} options`);
    }
    if (type === 'flip') {
      if (!isText(card.front)) err(`${where} needs a "front"`);
      if (!isText(card.back)) err(`${where} needs a "back"`);
    }
    if (type === 'classify') {
      if (!isText(card.quote)) err(`${where} needs a "quote"`);
      if (!Array.isArray(card.categories) || card.categories.length < 2) err(`${where} needs at least two "categories"`);
      else if (!card.categories.includes(card.answer)) err(`${where} has "answer" = ${JSON.stringify(card.answer)}, which isn't one of its categories`);
    }

    if (type === 'rewrite') {
      if (!isText(card.task)) err(`${where} needs a "task" (what to rewrite it as)`);
      if (!isText(card.directive)) err(`${where} needs a "directive" (the cue to rewrite)`);
      if (!isText(card.example)) err(`${where} needs an "example" (your version from your notes)`);
    }

    if (type === 'map') {
      if (!isText(card.title)) err(`${where} needs a "title"`);
      const kw = Array.isArray(card.keywords) ? card.keywords : [];
      if (kw.length < 2) err(`${where} needs at least two "keywords"`);
      const ids = new Set(kw.map((k: any) => k?.id));
      if (ids.size !== kw.length) err(`${where} has keywords with missing or repeated ids`);
      for (const k of kw) if (!isText(k?.l)) err(`${where} has a keyword with no words ("l")`);
      const members = new Set<string>();
      const groupIds = new Set<string>();
      for (const g of Array.isArray(card.groups) ? card.groups : []) {
        if (!isText(g?.id)) err(`${where} has a group with no "id"`);
        else if (groupIds.has(g.id)) err(`${where} reuses group id "${g.id}"`);
        else groupIds.add(g.id);
        if (!isText(g?.l)) err(`${where} has a group with no name ("l")`);
        for (const m of g?.members ?? []) {
          if (!ids.has(m)) err(`${where}: group "${g.l}" lists "${m}", which isn't a keyword`);
          if (members.has(m)) err(`${where}: keyword "${m}" is in more than one group`);
          members.add(m);
        }
      }
      for (const e of Array.isArray(card.edges) ? card.edges : [])
        if (!ids.has(e?.f) || !ids.has(e?.t)) err(`${where} has a link from "${e?.f}" to "${e?.t}", which aren't both keywords`);
    }

    const prompt = card.q ?? card.front ?? card.quote ?? card.directive ?? card.title;
    if (isText(prompt)) {
      const k = String(prompt).trim().toLowerCase();
      if (prompts.has(k)) warn(`${where} asks the same thing as ${prompts.get(k)}`);
      else prompts.set(k, card.id ?? where);
    }
    const answer = type === 'flip' ? card.back : type === 'mc' && Array.isArray(card.o) ? card.o[card.c] : undefined;
    const items = listItems(answer);
    if (items > MAX_LIST_ITEMS)
      warn(`${where} asks for a list of ${items} items. Lists that long are hard to recall in one go; consider splitting it in your notes`);

    if (card.concept && card.concept !== 'GAP' && !conceptIds.has(card.concept))
      warn(`${where} uses concept "${card.concept}", which isn't listed in the deck's "concepts"`);
    const hasDrive = isText(card.drive_url) && card.drive_url !== 'GAP';
    if ((!isText(card.source_url) || card.source_url === 'GAP') && !hasDrive) noSource++;
    if (!hasDrive) noDrive++;
    const gapFields = Object.entries(card)
      .filter(([k, v]) => !SOURCE_FIELDS.has(k) && (v === 'GAP' || (Array.isArray(v) && v.some((item) => item === 'GAP'))))
      .map(([k]) => k);
    if (type === 'map') {
      if (Array.isArray(card.keywords) && card.keywords.some((k: any) => k?.id === 'GAP' || k?.l === 'GAP' || k?.s === 'GAP')) gapFields.push('keywords');
      if (Array.isArray(card.groups) && card.groups.some((g: any) => g?.id === 'GAP' || g?.l === 'GAP' || (Array.isArray(g?.members) && g.members.includes('GAP')))) gapFields.push('groups');
      if (Array.isArray(card.edges) && card.edges.some((e: any) => e?.f === 'GAP' || e?.t === 'GAP' || e?.l === 'GAP')) gapFields.push('edges');
    }
    if (gapFields.length || (card.gaps ?? []).length)
      warn(`${where} has gaps (${[...new Set([...gapFields, ...(card.gaps ?? [])])].join(', ')}) and stays out of reviews`);
  });

  if (noDrive)
    warn(`${noDrive} ${noDrive === 1 ? 'card has' : 'cards have'} no Drive source yet ("drive_url"), so you can't cite where the answer comes from`);
  if (noSource && !deckSource)
    warn(`${noSource} ${noSource === 1 ? 'card has' : 'cards have'} no Notion link or Drive source, and the deck has no Notion link ("source_url"), so the answer side can't link back to where it came from`);
  return { errors, warnings };
}

/**
 * How many items the longest list in an answer has: a sentence of short,
 * comma- or semicolon-separated items ("Elevation, depression, protraction, ...").
 * Ordinary sentences with a clause or two don't count.
 */
export function listItems(text: unknown): number {
  if (typeof text !== 'string') return 0;
  let most = 0;
  for (const sentence of text.split(/(?<=[.!?])\s+|\n+/)) {
    const parts = sentence.split(/[,;]/).map((p) => p.trim().replace(/^(and|or)\s+/i, '').replace(/[.!?]$/, '')).filter(Boolean);
    if (parts.length > 2 && parts.every((p) => p.split(/\s+/).length <= 4)) most = Math.max(most, parts.length);
  }
  return most;
}
