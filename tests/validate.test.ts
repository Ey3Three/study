import { describe, expect, it } from 'vitest';
import mi from '../decks/mi.json';
import shoulder from '../decks/shoulder.json';
import { listItems, validateDeck } from '../src/core/validate';

describe('validateDeck', () => {
  it('passes the MI deck', () => {
    expect(validateDeck(mi, 'mi.json').errors).toEqual([]);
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

  it('passes the shoulder deck', () => {
    expect(validateDeck(shoulder, 'shoulder.json').errors).toEqual([]);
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

  it('checks map cards', () => {
    const { errors } = validateDeck({
      id: 'x',
      title: 'X',
      cards: [{
        id: 'm', type: 'map', title: 'T',
        keywords: [{ id: 'a', l: 'A', x: 0, y: 0 }, { id: 'b', l: 'B', x: 0, y: 0 }],
        groups: [{ id: 'g', l: 'G', members: ['a', 'zz'], x: 0, y: 0 }],
        edges: [{ f: 'a', t: 'nope' }],
      }],
    });
    expect(errors.join('\n')).toMatch(/lists "zz"/);
    expect(errors.join('\n')).toMatch(/aren't both keywords/);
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
