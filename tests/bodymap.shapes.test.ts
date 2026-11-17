import { describe, expect, it } from 'vitest';
import { BODY_VIEWBOX, HEAD_PATH, JOINT_POINTS, SHAPES, type BodySide, type BodyView } from '@/components/bodymap/shapes';
import { SEED } from '@/data/seed';

const REGIONS = SEED.muscleRegions;
const REGION_IDS = new Set<string>(REGIONS.map((r) => r.id));
const JOINT_IDS = new Set<string>(SEED.joints.map((j) => j.id));
const VIEWS: BodyView[] = ['front', 'back'];

function numbersIn(d: string): number[] {
  return (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
}

describe('body map shapes: regions', () => {
  it('has 23 regions in the seed', () => {
    expect(REGIONS).toHaveLength(23);
  });

  it('every region has a left and a right shape on every view its region says', () => {
    for (const r of REGIONS) {
      const views: BodyView[] = r.view === 'both' ? ['front', 'back'] : [r.view];
      for (const v of views) {
        for (const side of ['l', 'r'] as BodySide[]) {
          const hit = SHAPES[v].filter((s) => s.region === r.id && s.side === side);
          expect(hit, `${r.id} ${side} on ${v}`).toHaveLength(1);
        }
      }
    }
  });

  it('no region is drawn on a view it does not belong to', () => {
    for (const r of REGIONS) {
      const wrong = VIEWS.filter((v) => r.view !== 'both' && v !== r.view);
      for (const v of wrong) expect(SHAPES[v].some((s) => s.region === r.id), `${r.id} on ${v}`).toBe(false);
    }
  });

  it('uses no unknown region ids and no duplicate region/side pairs', () => {
    for (const v of VIEWS) {
      const seen = new Set<string>();
      for (const s of SHAPES[v]) {
        expect(REGION_IDS.has(s.region), s.region).toBe(true);
        const key = `${s.region}:${s.side}`;
        expect(seen.has(key), `duplicate ${key} on ${v}`).toBe(false);
        seen.add(key);
      }
    }
  });

  it('every path has data, closed sub-shapes, and stays inside the view box', () => {
    const [, , w, h] = BODY_VIEWBOX.split(' ').map(Number);
    for (const v of VIEWS) {
      for (const s of SHAPES[v]) {
        expect(s.d.startsWith('M'), s.region).toBe(true);
        expect(s.d.trim().endsWith('Z'), s.region).toBe(true);
        const n = numbersIn(s.d);
        expect(n.length % 2).toBe(0);
        expect(n.length).toBeGreaterThanOrEqual(6);
        for (let i = 0; i < n.length; i += 2) {
          expect(n[i]).toBeGreaterThanOrEqual(0);
          expect(n[i]).toBeLessThanOrEqual(w);
          expect(n[i + 1]).toBeGreaterThanOrEqual(0);
          expect(n[i + 1]).toBeLessThanOrEqual(h);
        }
      }
    }
  });

  it('the left and right shapes of a region mirror each other', () => {
    for (const v of VIEWS) {
      for (const r of REGIONS) {
        const l = SHAPES[v].find((s) => s.region === r.id && s.side === 'l');
        const rt = SHAPES[v].find((s) => s.region === r.id && s.side === 'r');
        if (!l || !rt) continue;
        const [, , w] = BODY_VIEWBOX.split(' ').map(Number);
        const a = numbersIn(l.d);
        const b = numbersIn(rt.d);
        expect(a.length, r.id).toBe(b.length);
        const xs = (n: number[]) => n.filter((_, i) => i % 2 === 0).sort((p, q) => p - q);
        const ax = xs(a).map((x) => Math.round((w - x) * 10) / 10);
        const bx = xs(b);
        ax.sort((p, q) => p - q);
        ax.forEach((x, i) => expect(Math.abs(x - bx[i])).toBeLessThan(0.11));
      }
    }
  });

  it('draws small regions after the big ones so they win where hit areas overlap', () => {
    for (const v of VIEWS) {
      const idx = (id: string) => SHAPES[v].findIndex((s) => s.region === id);
      const big = v === 'front' ? 'chest_lower' : 'lats';
      const small = v === 'front' ? 'hip_flexors' : 'rotator_cuff';
      expect(idx(small)).toBeGreaterThan(idx(big));
    }
  });

  it('has head outlines for both views', () => {
    expect(HEAD_PATH.front.length).toBeGreaterThan(10);
    expect(HEAD_PATH.back.length).toBeGreaterThan(10);
  });
});

describe('body map shapes: joints', () => {
  it('has the 14 joint points: neck, lower spine, and left and right shoulder, elbow, wrist, hip, knee, ankle', () => {
    const keys = new Set(JOINT_POINTS.map((j) => `${j.joint}:${j.side ?? '-'}`));
    const expected = ['neck:-', 'lower_spine:-'];
    for (const j of ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle']) expected.push(`${j}:l`, `${j}:r`);
    expect(expected).toHaveLength(14);
    for (const k of expected) expect(keys.has(k), k).toBe(true);
    const distinct = new Set(JOINT_POINTS.map((j) => `${j.joint}:${j.side ?? '-'}`));
    expect(distinct.size).toBe(14);
  });

  it('uses only joint ids from the seed, and single-point joints have no side', () => {
    for (const j of JOINT_POINTS) {
      expect(JOINT_IDS.has(j.joint), j.joint).toBe(true);
      const sided = SEED.joints.find((x) => x.id === j.joint)!.sided;
      expect(j.side === null, `${j.joint} side`).toBe(!sided);
    }
  });

  it('every joint point sits inside the view box', () => {
    const [, , w, h] = BODY_VIEWBOX.split(' ').map(Number);
    for (const j of JOINT_POINTS) {
      expect(j.cx).toBeGreaterThan(0);
      expect(j.cx).toBeLessThan(w);
      expect(j.cy).toBeGreaterThan(0);
      expect(j.cy).toBeLessThan(h);
    }
  });

  it('left and right joint points mirror each other', () => {
    for (const v of VIEWS) {
      for (const j of JOINT_POINTS.filter((p) => p.view === v && p.side === 'l')) {
        const twin = JOINT_POINTS.find((p) => p.view === v && p.joint === j.joint && p.side === 'r');
        expect(twin, `${j.joint} on ${v}`).toBeDefined();
        expect(Math.abs(twin!.cx + j.cx - 200)).toBeLessThan(0.11);
        expect(twin!.cy).toBe(j.cy);
      }
    }
  });
});
