import { describe, expect, test } from 'bun:test';

import {
  createRng,
  levelBand,
  makeRound,
  MOVING_FROM,
  roundKind,
  movingChance,
  SHRINKING_FROM,
  shrinkingChance,
  SPEED_FROM,
  SPEED_STEPS,
  WARMUP_LEVELS,
  ZONE_FROM,
  ZONE_STEPS,
  zoneAt,
} from '@/game/levels';

const LEVELS = Array.from({ length: 600 }, (_, i) => i + 1);

describe('createRng', () => {
  test('is deterministic for a given seed', () => {
    const a = createRng(12345);
    const b = createRng(12345);
    const drawsA = Array.from({ length: 50 }, () => a());
    const drawsB = Array.from({ length: 50 }, () => b());
    expect(drawsA).toEqual(drawsB);
  });

  test('different seeds diverge', () => {
    const a = createRng(1);
    const b = createRng(2);
    expect(Array.from({ length: 20 }, () => a())).not.toEqual(
      Array.from({ length: 20 }, () => b()),
    );
  });

  test('stays within [0, 1)', () => {
    const rng = createRng(99);
    for (let i = 0; i < 5000; i++) {
      const v = rng();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  test('a zero seed does not collapse to a constant', () => {
    const rng = createRng(0);
    const draws = new Set(Array.from({ length: 20 }, () => rng()));
    expect(draws.size).toBeGreaterThan(1);
  });
});

describe('makeRound band invariants', () => {
  test('bands nest: perfect < great < zone, across all levels', () => {
    for (const level of LEVELS) {
      const r = makeRound(level, { rng: createRng(level) });
      expect(r.perfectHalf).toBeGreaterThan(0);
      expect(r.greatHalf).toBeGreaterThan(r.perfectHalf);
      expect(r.zoneHalf).toBeGreaterThan(r.greatHalf);
    }
  });

  test('the zone always fits inside the meter', () => {
    for (const level of LEVELS) {
      const r = makeRound(level, { rng: createRng(level) });
      expect(r.target - r.zoneHalf).toBeGreaterThan(0);
      expect(r.target + r.zoneHalf).toBeLessThan(1);
    }
  });

  test('fill is fast but never below the floor', () => {
    for (const level of LEVELS) {
      const r = makeRound(level, { rng: createRng(level) });
      expect(r.fillMs).toBeGreaterThanOrEqual(900);
      expect(r.fillMs).toBeLessThanOrEqual(3600);
    }
  });

  test('the meter never slows down as levels go up', () => {
    for (const level of LEVELS.slice(1)) {
      const prev = makeRound(level - 1, { rng: createRng(1) });
      const r = makeRound(level, { rng: createRng(1) });
      expect(r.fillMs).toBeLessThanOrEqual(prev.fillMs);
    }
  });

  test('level is clamped to at least 1', () => {
    expect(makeRound(0).level).toBe(1);
    expect(makeRound(-10).level).toBe(1);
  });

  test('difficulty is monotonic in spirit — deep zones are tighter than early ones', () => {
    const early = makeRound(1, { rng: createRng(7) });
    const deep = makeRound(150, { rng: createRng(7) });
    expect(deep.zoneHalf).toBeLessThan(early.zoneHalf);
    expect(deep.perfectHalf).toBeLessThan(early.perfectHalf);
  });
});

describe('makeRound stages', () => {
  const at = (level: number) => makeRound(level, { rng: createRng(5) });

  test('the first levels are slow, and the meter speeds up from SPEED_FROM', () => {
    for (let level = 2; level < SPEED_FROM; level++) {
      expect(at(level).fillMs).toBe(at(1).fillMs);
    }
    expect(at(SPEED_FROM).fillMs).toBeLessThan(at(SPEED_FROM - 1).fillMs);
  });

  test('the zone, Great and Perfect keep their size until ZONE_FROM', () => {
    for (let level = 2; level < ZONE_FROM; level++) {
      expect(at(level).zoneHalf).toBe(at(1).zoneHalf);
      expect(at(level).greatHalf).toBe(at(1).greatHalf);
      expect(at(level).perfectHalf).toBe(at(1).perfectHalf);
    }
  });

  test('moving zones join after the first speed jump, before the zone shrinks', () => {
    expect(MOVING_FROM - SPEED_STEPS[0]).toBeGreaterThanOrEqual(5);
    expect(ZONE_FROM - MOVING_FROM).toBeGreaterThanOrEqual(5);
    expect(SHRINKING_FROM).toBeGreaterThan(ZONE_FROM);
  });

  test('a speed step is a clear jump in speed, with the zone about the same', () => {
    for (const step of SPEED_STEPS) {
      expect(at(step).fillMs).toBeLessThan(at(step - 1).fillMs * 0.85);
      expect(at(step).zoneHalf).toBeGreaterThan(at(step - 1).zoneHalf * 0.95);
    }
  });

  test('a zone step is a clear jump in tightness, with the speed about the same', () => {
    for (const step of ZONE_STEPS) {
      expect(at(step).zoneHalf).toBeLessThan(at(step - 1).zoneHalf * 0.9);
      expect(at(step).perfectHalf).toBeLessThan(at(step - 1).perfectHalf);
      expect(at(step).fillMs).toBeGreaterThan(at(step - 1).fillMs * 0.95);
    }
  });

  test('speed and zone never step up on the same level', () => {
    for (const step of SPEED_STEPS) {
      expect(ZONE_STEPS as readonly number[]).not.toContain(step);
    }
  });

  test('the zone never widens as levels go up', () => {
    for (const level of LEVELS.slice(1)) {
      expect(at(level).zoneHalf).toBeLessThanOrEqual(at(level - 1).zoneHalf);
    }
  });

  test('moving and shrinking odds start at their gates and climb to a cap', () => {
    expect(movingChance(MOVING_FROM - 1)).toBe(0);
    expect(movingChance(MOVING_FROM)).toBeGreaterThan(0);
    expect(shrinkingChance(SHRINKING_FROM - 1)).toBe(0);
    expect(shrinkingChance(SHRINKING_FROM)).toBeGreaterThan(0);
    for (const level of LEVELS.slice(1)) {
      expect(movingChance(level)).toBeGreaterThanOrEqual(
        movingChance(level - 1),
      );
      expect(shrinkingChance(level)).toBeGreaterThanOrEqual(
        shrinkingChance(level - 1),
      );
    }
    expect(movingChance(600)).toBeLessThanOrEqual(0.35);
    expect(shrinkingChance(600)).toBeLessThanOrEqual(0.28);
  });
});

describe('makeRound warm-up', () => {
  test('warm-up levels keep a full-size meter and a wide zone', () => {
    for (let level = 1; level <= WARMUP_LEVELS; level++) {
      const r = makeRound(level, { rng: createRng(level) });
      expect(r.meterScale).toBe(1);
      expect(r.zoneHalf).toBeGreaterThanOrEqual(0.05);
      expect(r.moving).toBe(false);
      expect(r.shrinking).toBe(false);
    }
  });

  test('moving and shrinking zones never appear before their gate levels', () => {
    for (let level = 1; level < MOVING_FROM; level++) {
      expect(makeRound(level, { rng: createRng(level) }).moving).toBe(false);
    }
    for (let level = 1; level < SHRINKING_FROM; level++) {
      expect(makeRound(level, { rng: createRng(level) }).shrinking).toBe(false);
    }
  });
});

describe('makeRound determinism — the daily challenge contract', () => {
  test('same seed produces an identical round sequence', () => {
    const run = (seed: number) => {
      const rng = createRng(seed);
      let previousTarget: number | undefined;
      return LEVELS.map((level) => {
        const r = makeRound(level, { previousTarget, rng });
        previousTarget = r.target;
        return r;
      });
    };
    expect(run(20260803)).toEqual(run(20260803));
  });

  test('different seeds produce different sequences', () => {
    const first = (seed: number) => makeRound(20, { rng: createRng(seed) });
    expect(first(1).target).not.toBe(first(2).target);
  });
});

describe('makeRound target spacing', () => {
  test('consecutive targets are pushed apart past the warm-up', () => {
    const rng = createRng(42);
    let previousTarget = 0.5;
    let tooClose = 0;
    for (let level = WARMUP_LEVELS + 1; level <= 100; level++) {
      const r = makeRound(level, { previousTarget, rng });
      if (Math.abs(r.target - previousTarget) < 0.09) tooClose++;
      previousTarget = r.target;
    }
    // Retry loop gives up after 6 tries, so a few may slip through.
    expect(tooClose).toBeLessThan(10);
  });
});

describe('zoneAt', () => {
  test('a static zone is identical at every point of the fill', () => {
    const r = makeRound(5, { rng: createRng(3) });
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      expect(zoneAt(r, t)).toEqual({
        target: r.target,
        zoneHalf: r.zoneHalf,
        greatHalf: r.greatHalf,
        perfectHalf: r.perfectHalf,
      });
    }
  });

  test('a moving zone interpolates linearly from target to targetEnd', () => {
    const r = { ...makeRound(40), moving: true, target: 0.2, targetEnd: 0.8 };
    expect(zoneAt(r, 0).target).toBeCloseTo(0.2, 10);
    expect(zoneAt(r, 0.5).target).toBeCloseTo(0.5, 10);
    expect(zoneAt(r, 1).target).toBeCloseTo(0.8, 10);
  });

  test('a shrinking zone only eats the outer Nice ring', () => {
    const base = makeRound(50);
    const r = {
      ...base,
      shrinking: true,
      zoneHalf: 0.05,
      zoneHalfEnd: 0.02,
      greatHalf: 0.01,
      perfectHalf: 0.004,
    };
    expect(zoneAt(r, 0).zoneHalf).toBeCloseTo(0.05, 10);
    expect(zoneAt(r, 1).zoneHalf).toBeCloseTo(0.02, 10);
    // Great and Perfect must hold still while Nice tightens.
    for (const t of [0, 0.5, 1]) {
      expect(zoneAt(r, t).greatHalf).toBe(r.greatHalf);
      expect(zoneAt(r, t).perfectHalf).toBe(r.perfectHalf);
      expect(zoneAt(r, t).zoneHalf).toBeGreaterThan(r.greatHalf);
    }
  });

  test('shrink never collapses the zone into the Great band', () => {
    const base = makeRound(60);
    const r = {
      ...base,
      shrinking: true,
      zoneHalf: 0.05,
      zoneHalfEnd: 0.001,
      greatHalf: 0.01,
    };
    expect(zoneAt(r, 1).zoneHalf).toBeGreaterThan(r.greatHalf);
  });
});

describe('makeRound deep levels', () => {
  test('a shrinking zone never widens, however deep the run', () => {
    const rng = createRng(1);
    for (let level = SHRINKING_FROM; level <= 600; level++) {
      for (let i = 0; i < 20; i++) {
        const r = makeRound(level, { rng });
        if (!r.shrinking) continue;
        // A round tagged shrinking really shrinks
        expect(r.zoneHalfEnd).toBeLessThan(r.zoneHalf);
        expect(zoneAt(r, 1).zoneHalf).toBeLessThanOrEqual(r.zoneHalf);
      }
    }
  });
});

describe('levelBand', () => {
  test('splits at the step-ups and at 30', () => {
    expect([1, 9, 10, 19, 20, 29, 30, 300].map(levelBand)).toEqual([
      'l1_9',
      'l1_9',
      'l10_19',
      'l10_19',
      'l20_29',
      'l20_29',
      'l30p',
      'l30p',
    ]);
  });
});

describe('roundKind', () => {
  test('names each zone kind for analytics', () => {
    const base = makeRound(5);
    expect(roundKind({ ...base, moving: false, shrinking: false })).toBe(
      'static',
    );
    expect(roundKind({ ...base, moving: true, shrinking: false })).toBe(
      'moving',
    );
    expect(roundKind({ ...base, moving: false, shrinking: true })).toBe(
      'shrinking',
    );
    expect(roundKind({ ...base, moving: true, shrinking: true })).toBe(
      'moving_shrinking',
    );
  });
});
