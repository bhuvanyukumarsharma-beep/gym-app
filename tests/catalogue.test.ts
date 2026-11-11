import { describe, expect, it } from 'vitest';
import { SEED } from '@/data/seed';
import { APPARATUS, APPARATUS_IDS } from '@/data/apparatus';
import { DRAWINGS } from '@/components/equipment/drawings';

describe('exercise library and equipment catalogue', () => {
  it('has 188 exercises with unique ids', () => {
    expect(SEED.exercises).toHaveLength(188);
    expect(new Set(SEED.exercises.map((e) => e.id)).size).toBe(188);
  });
  it('every exercise points at least one known piece of equipment', () => {
    for (const e of SEED.exercises) {
      expect(e.apparatus.length, e.id).toBeGreaterThan(0);
      for (const a of e.apparatus) expect(APPARATUS[a], `${e.id} -> ${a}`).toBeDefined();
    }
  });
  it('every piece of equipment has a drawing, a name and a description', () => {
    for (const id of APPARATUS_IDS) {
      expect(DRAWINGS[id], `drawing for ${id}`).toBeDefined();
      expect(APPARATUS[id].name.length).toBeGreaterThan(2);
      expect(APPARATUS[id].spot.length).toBeGreaterThan(20);
      expect(APPARATUS[id].setup.length).toBeGreaterThan(20);
    }
  });
  it('no drawing exists without a catalogue entry', () => {
    for (const id of Object.keys(DRAWINGS)) expect(APPARATUS[id], id).toBeDefined();
  });
  it('every exercise has primary muscles that exist', () => {
    const muscles = new Set(SEED.muscleRegions.map((m) => m.id));
    for (const e of SEED.exercises) {
      expect(e.primary.length, e.id).toBeGreaterThan(0);
      for (const m of [...e.primary, ...e.secondary]) expect(muscles.has(m), `${e.id}: ${m}`).toBe(true);
    }
  });
});
