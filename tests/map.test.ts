import { describe, expect, it } from 'vitest';
import mi from '../decks/mi.json';
import { groupOf, scoreMap, type MapAttempt } from '../src/core/map';
import type { MapCard } from '../src/core/types';

const card = (mi.cards as unknown[]).find((c: any) => c.type === 'map') as MapCard;

/** A perfect attempt: every keyword in its group, every link drawn. */
const perfect = (): MapAttempt => ({
  placement: Object.fromEntries(card.keywords.map((k) => [k.id, groupOf(card, k.id)])),
  edges: card.edges.map(({ f, t, l }) => ({ f, t, l })),
});

describe('map rebuild scoring', () => {
  it('the MI map has every keyword and link from your artifact', () => {
    expect(card.keywords).toHaveLength(26);
    expect(card.groups).toHaveLength(5);
    expect(card.edges).toHaveLength(12);
  });

  it('gives full marks for a perfect rebuild', () => {
    const s = scoreMap(card, perfect());
    expect(s.groupsRight).toBe(s.groupsTotal);
    expect(s.matched).toBe(12);
    expect(s.extra).toEqual([]);
    expect(s.reversed).toBe(0);
  });

  it('counts a link drawn the wrong way round as recalled but reversed', () => {
    const a = perfect();
    a.edges = a.edges.map((e) => (e.f === 'rr' ? { f: e.t, t: e.f } : e));
    const s = scoreMap(card, a);
    expect(s.matched).toBe(12);
    expect(s.reversed).toBe(1);
  });

  it('treats keywords with the same words as interchangeable (the two Elicits)', () => {
    const a = perfect();
    a.edges = a.edges.map((e) => (e.f === 'e1' ? { f: 'e2', t: 'pr' } : e.t === 'e2' ? { f: 'pr', t: 'e1' } : e));
    expect(scoreMap(card, a).matched).toBe(12);
  });

  it('lists missed links, extra links and misplaced keywords', () => {
    const a = perfect();
    a.edges = a.edges.filter((e) => e.f !== 'mi').concat({ f: 'sw', t: 'eb', l: 'overrides' });
    a.placement = { ...a.placement, sp: null, mi: 'g1' };
    const s = scoreMap(card, a);
    expect(s.matched).toBe(11);
    expect(s.edges.filter((e) => e.status === 'missed').map((e) => e.ref.f)).toEqual(['mi']);
    expect(s.extra).toEqual([{ f: 'sw', t: 'eb', l: 'overrides' }]);
    expect(s.misplaced.sort()).toEqual(['mi', 'sp']);
  });

  it("doesn't let one drawn link match two reference links", () => {
    const s = scoreMap(card, { placement: {}, edges: [{ f: 'e1', t: 'pr' }] });
    expect(s.matched).toBe(1);
  });
});
