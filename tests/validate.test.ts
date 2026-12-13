import { describe, expect, it } from 'vitest';
import { listItems, validateDeck } from '../src/core/validate';

const deckModules = import.meta.glob<{ default: unknown }>('../decks/*.json', { eager: true });

describe('validateDeck', () => {
  it('validates all decks in decks/ with zero errors', () => {
    const entries = Object.entries(deckModules).sort(([a], [b]) => a.localeCompare(b));
    expect(entries.length).toBeGreaterThanOrEqual(16);
    for (const [path, mod] of entries) {
      const file = path.split('/').pop() ?? path;
      expect(validateDeck(mod.default, file).errors, file).toEqual([]);
    }
  });

  it('catches a bad answer index and a reused id', () => {
    const { errors } = validateDeck({
      id: 'x',
      title: 'X',
      cards: [
        { id: 'a', q: 'q', o: ['1', '2'], c: 2 },
        { id: 'a', type: 'flip', front: 'f', back: 'b' },
      ],
    });
    expect(errors.join('\n')).toMatch(/not an index/);
    expect(errors.join('\n')).toMatch(/reuses id/);
  });

  it('checks classify cards', () => {
    const { errors } = validateDeck({
      id: 'x',
      title: 'X',
      cards: [{ id: 'a', type: 'classify', quote: 'I will...', categories: ['Desire', 'Commitment'], answer: 'Need' }],
    });
    expect(errors.join('\n')).toMatch(/isn't one of its categories/);
  });

  it('checks rewrite cards', () => {
    const { errors } = validateDeck({ id: 'x', title: 'X', cards: [{ id: 'a', type: 'rewrite', task: 'Evocative cue', directive: 'd' }] });
    expect(errors.join('\n')).toMatch(/needs an "example"/);
  });

  it('checks map cards including group id uniqueness', () => {
    const { errors } = validateDeck({
      id: 'x',
      title: 'X',
      cards: [{
        id: 'm', type: 'map', title: 'T',
        keywords: [{ id: 'a', l: 'A', x: 0, y: 0 }, { id: 'b', l: 'B', x: 0, y: 0 }],
        groups: [
          { id: 'g', l: 'G', members: ['a', 'zz'], x: 0, y: 0 },
          { id: 'g', l: 'G2', members: [], x: 0, y: 0 },
          { id: '', l: 'NoId', members: [], x: 0, y: 0 },
        ],
        edges: [{ f: 'a', t: 'nope' }],
      }],
    });
    expect(errors.join('\n')).toMatch(/lists "zz"/);
    expect(errors.join('\n')).toMatch(/aren't both keywords/);
    expect(errors.join('\n')).toMatch(/reuses group id "g"/);
    expect(errors.join('\n')).toMatch(/group with no "id"/);
  });

  it('warns on GAP inside array elements and nested map fields', () => {
    const { warnings } = validateDeck({
      id: 'x',
      title: 'X',
      source_url: 'https://example.com',
      cards: [
        { id: 'mc1', q: 'Question?', o: ['Good', 'GAP'], c: 0 },
        {
          id: 'm1', type: 'map', title: 'Map',
          keywords: [{ id: 'a', l: 'GAP', x: 0, y: 0 }, { id: 'b', l: 'B', x: 0, y: 0 }],
          groups: [{ id: 'g1', l: 'G', members: ['a'], x: 0, y: 0 }],
          edges: [{ f: 'a', t: 'b', l: 'GAP' }],
        },
      ],
    });
    expect(warnings.join('\n')).toMatch(/mc1.*has gaps \(o\)/);
    expect(warnings.join('\n')).toMatch(/m1.*has gaps \(keywords, edges\)/);
  });

  it('warns on long lists and repeated prompts', () => {
    const { warnings } = validateDeck({
      id: 'x',
      title: 'X',
      source_url: 'https://example.com',
      cards: [
        { id: 'a', type: 'flip', front: 'Name them', back: 'Elevation, depression, protraction, retraction, upward rotation.' },
        { id: 'b', type: 'flip', front: 'name them ', back: 'Two.' },
      ],
    });
    expect(warnings.join('\n')).toMatch(/list of 5 items/);
    expect(warnings.join('\n')).toMatch(/same thing as a/);
  });
});

describe('listItems', () => {
  it('counts short list items but not ordinary clauses', () => {
    expect(listItems('Elevation, depression, protraction, retraction, upward rotation, downward rotation.')).toBe(6);
    expect(listItems('Stabilizes, flexes, and adducts the shoulder joint, alongside the rotator cuff and pectoralis major.')).toBe(0);
    expect(listItems('The sternum (breastbone) and the clavicle (collarbone).')).toBe(0);
  });
});
