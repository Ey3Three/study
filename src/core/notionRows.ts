// Converts between deck cards and rows of the Notion "Study Cards" database.
// Pure and self-contained so the pull script can run it with plain Node, and tests can check
// that cards → rows → cards gives back exactly the same decks.

export interface ConceptConfig {
  id: string;
  label: string;
  /** The Notion select option, when it differs from the label (Notion options can't hold commas). */
  notion?: string;
}

export interface DeckConfig {
  id: string;
  /** The Deck option in Notion. */
  notion: string;
  title: string;
  version?: number;
  source_url?: string;
  concepts: ConceptConfig[];
}

export interface NotionConfig {
  database_id: string;
  decks: DeckConfig[];
}

/** One database row, with Notion's property types already flattened to plain values. */
export interface Row {
  pageId: string;
  prompt: string;
  cardId: string;
  deck: string;
  type: string;
  concept: string;
  order: number | null;
  answer: string;
  options: string;
  correct: number | null;
  explanation: string;
  right: string;
  wrong: string;
  task: string;
  source: string;
  /** The Google Doc in Drive that backs the card. */
  driveSource?: string;
  /** How the source is cited. */
  citedAs?: string;
  /** Your own version of the answer. */
  inMyWords?: string;
  /** PACER type, as the Notion option (Procedural, Analogous, ...). */
  infoType?: string;
  toConfirm: string[];
  status: string;
  /** Map cards: the JSON in the page's code block ({ keywords, groups, edges }). */
  body?: string;
}

export const TYPE_NAMES: Record<string, string> = {
  mc: 'Multiple choice',
  flip: 'Flip',
  classify: 'Classify',
  rewrite: 'Rewrite',
  map: 'Map',
};
const TYPE_IDS = Object.fromEntries(Object.entries(TYPE_NAMES).map(([id, name]) => [name, id]));

const GAP = 'GAP';
const lines = (s: string) => s.split('\n').map((l) => l.trim()).filter(Boolean);
/** A required field: empty in Notion means your notes don't have it yet. */
const need = (s: string) => (s.trim() ? s.trim() : GAP);
const opt = (s: string) => (s.trim() ? s.trim() : undefined);

export const conceptOption = (c: ConceptConfig) => c.notion ?? c.label;

/** A card with no Card ID gets one from its Notion page. Page ids in one workspace share their start, so use the end. */
export const pageCardId = (pageId: string) => `n-${pageId.replace(/-/g, '').slice(-8)}`;

export function slug(s: string) {
  return s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export interface PullResult {
  decks: any[];
  warnings: string[];
}

/** Builds deck files from rows. Rows for decks not in the config are reported and skipped. */
export function rowsToDecks(rows: Row[], config: NotionConfig): PullResult {
  const warnings: string[] = [];
  const decks: any[] = [];
  for (const dc of config.decks) {
    const mine = rows
      .filter((r) => r.deck === dc.notion && r.status !== 'Paused')
      .sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity) || a.prompt.localeCompare(b.prompt));
    const concepts = [...dc.concepts.map(({ id, label }) => ({ id, label }))];
    const cards = mine.map((r) => {
      let concept: string | undefined;
      if (r.concept) {
        const known = dc.concepts.find((c) => conceptOption(c) === r.concept);
        if (known) concept = known.id;
        else {
          const s = slug(r.concept);
          if (!s) {
            warnings.push(`${dc.id}: concept "${r.concept}" has no ASCII letters or digits for an id; add it to notion.config.json.`);
          } else {
            concept = s;
            if (!concepts.some((c) => c.id === concept)) concepts.push({ id: concept, label: r.concept });
            warnings.push(`${dc.id}: concept "${r.concept}" isn't in notion.config.json yet; using id "${concept}". Add it there to keep its id fixed.`);
          }
        }
      }
      return rowToCard(r, concept, warnings);
    });
    const deck: any = { id: dc.id, title: dc.title };
    if (dc.version !== undefined) deck.version = dc.version;
    if (dc.source_url) deck.source_url = dc.source_url;
    deck.concepts = concepts;
    deck.cards = cards;
    decks.push(deck);
  }
  for (const r of rows) {
    if (!config.decks.some((d) => d.notion === r.deck))
      warnings.push(`Row "${r.prompt}" is in deck "${r.deck || '(none)'}", which isn't in notion.config.json; skipped.`);
  }
  return { decks, warnings };
}

export function rowToCard(r: Row, concept: string | undefined, warnings: string[] = []): any {
  const id = r.cardId.trim() || pageCardId(r.pageId);
  const type = TYPE_IDS[r.type] ?? 'flip';
  if (!TYPE_IDS[r.type]) warnings.push(`${id}: no Type set; treated as Flip.`);
  const card: any = { id, type };
  if (concept) card.concept = concept;
  if (r.toConfirm.length) card.to_confirm = r.toConfirm;
  if (opt(r.source)) card.source_url = r.source.trim();
  if (opt(r.driveSource ?? '')) card.drive_url = r.driveSource!.trim();
  if (opt(r.citedAs ?? '')) card.cite = r.citedAs!.trim();
  if (opt(r.inMyWords ?? '')) card.mine = r.inMyWords!.trim();
  const info = (r.infoType ?? '').trim().toLowerCase();
  if (['procedural', 'analogous', 'conceptual', 'evidence', 'reference'].includes(info)) card.info = info;
  const hex = r.pageId.replace(/-/g, '');
  if (/^[0-9a-f]{32}$/i.test(hex)) card.notion_url = `https://app.notion.com/p/${hex}`;
  switch (type) {
    case 'mc': {
      const o = lines(r.options);
      card.q = need(r.prompt);
      card.o = o.length ? o : [GAP, GAP];
      card.c = r.correct ? r.correct - 1 : 0;
      if (!r.correct) warnings.push(`${id}: no Correct option; using the first.`);
      if (opt(r.explanation)) card.x = r.explanation.trim();
      if (opt(r.right)) card.ok = r.right.trim();
      if (opt(r.wrong)) card.no = r.wrong.trim();
      break;
    }
    case 'flip':
      card.front = need(r.prompt);
      card.back = need(r.answer);
      if (opt(r.explanation)) card.x = r.explanation.trim();
      break;
    case 'classify':
      card.quote = need(r.prompt);
      card.categories = lines(r.options);
      card.answer = need(r.answer);
      if (opt(r.explanation)) card.x = r.explanation.trim();
      break;
    case 'rewrite':
      card.task = need(r.task);
      card.directive = need(r.prompt);
      card.example = need(r.answer);
      if (opt(r.explanation)) card.x = r.explanation.trim();
      break;
    case 'map': {
      card.title = need(r.prompt);
      try {
        const data = JSON.parse(r.body ?? '');
        card.keywords = data.keywords;
        card.groups = data.groups;
        card.edges = data.edges;
      } catch {
        warnings.push(`${id}: the map's JSON code block is missing or not valid JSON.`);
        card.keywords = [];
        card.groups = [];
        card.edges = [];
      }
      break;
    }
  }
  return card;
}

/** The other direction, used to fill the database the first time and to test the round trip. */
export function cardToRow(card: any, deck: DeckConfig, order: number): Row {
  const type = card.type ?? 'mc';
  const concept = deck.concepts.find((c) => c.id === card.concept);
  const row: Row = {
    pageId: '',
    prompt: '',
    cardId: card.id,
    deck: deck.notion,
    type: TYPE_NAMES[type],
    concept: concept ? conceptOption(concept) : '',
    order,
    answer: '',
    options: '',
    correct: null,
    explanation: card.x ?? '',
    right: card.ok ?? '',
    wrong: card.no ?? '',
    task: card.task ?? '',
    source: card.source_url ?? '',
    driveSource: card.drive_url ?? '',
    citedAs: card.cite ?? '',
    inMyWords: card.mine ?? '',
    infoType: card.info ? card.info[0].toUpperCase() + card.info.slice(1) : '',
    toConfirm: card.to_confirm ?? [],
    status: 'Active',
  };
  if (type === 'mc') Object.assign(row, { prompt: card.q, options: card.o.join('\n'), correct: card.c + 1 });
  if (type === 'flip') Object.assign(row, { prompt: card.front, answer: card.back });
  if (type === 'classify') Object.assign(row, { prompt: card.quote, options: card.categories.join('\n'), answer: card.answer });
  if (type === 'rewrite') Object.assign(row, { prompt: card.directive, answer: card.example });
  if (type === 'map') Object.assign(row, { prompt: card.title, body: JSON.stringify({ keywords: card.keywords, groups: card.groups, edges: card.edges }) });
  return row;
}
