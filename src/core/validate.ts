// Checks a deck file for mistakes. Self-contained so `npm run check-decks` can run it with plain Node.

const KNOWN_TYPES = ['mc', 'flip', 'classify', 'rewrite', 'map'];
const BUILT_TYPES = ['mc', 'flip'];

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

    if (card.concept && card.concept !== 'GAP' && !conceptIds.has(card.concept))
      warn(`${where} uses concept "${card.concept}", which isn't listed in the deck's "concepts"`);
    if (!card.source_url) warn(`${where} has no "source_url"`);
    const gapFields = Object.entries(card).filter(([, v]) => v === 'GAP').map(([k]) => k);
    if (gapFields.length || (card.gaps ?? []).length)
      warn(`${where} has gaps (${[...new Set([...gapFields, ...(card.gaps ?? [])])].join(', ')}) and stays out of reviews`);
  });

  return { errors, warnings };
}
