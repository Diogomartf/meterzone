import type { RoundConfig } from './types';

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function ramp(level: number, halfLife: number) {
  return 1 - Math.exp(-(Math.max(1, level) - 1) / halfLife);
}

function grind(level: number) {
  // Extremely slow long-term pressure
  return Math.log2(1 + Math.max(0, level - 1) * 0.02);
}

/** Tiny seeded RNG for daily challenge reproducibility */
export function createRng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

export type MakeRoundOptions = {
  previousTarget?: number;
  rng?: () => number;
};

/**
 * Bump when the curve changes, so analytics can tell runs on one curve from
 * another (`game_ended.difficulty_version`). 1 was the original slow curve,
 * 2 tightened the zone from level 1 and stepped speed and zone together at 10
 * and 20. 3 put difficulty in stages. 4 widened Great from 2.2× to 3× Perfect
 * (same zone, more of it pays Great).
 */
export const DIFFICULTY_VERSION = 4;

// One new thing at a time: speed first, then moving zones, then a smaller
// zone once the player is used to the pace. `docs/difficulty.md` has the
// resulting table (`bun run docs:difficulty`).

/** Levels before this are slow, to learn the tap; the meter speeds up from here. */
export const SPEED_FROM = 3;
/** Rounds with a full-size meter and targets kept near the middle. */
export const WARMUP_LEVELS = 9;
/** Moving zones join here, five levels after the first speed jump and before the zone starts closing in. */
export const MOVING_FROM = 15;
/** The zone (with Great and Perfect) keeps its starting size until here. */
export const ZONE_FROM = 22;
/** Zones that shrink mid-fill, once the smaller zone is familiar. */
export const SHRINKING_FROM = 35;
/** Step-ups on top of the smooth climb, never on the same level. */
export const SPEED_STEPS = [10, 30] as const;
export const ZONE_STEPS = [ZONE_FROM, 40] as const;
const STEP_ZONE = 0.85; // zone, Great and Perfect × this at each zone step

/**
 * Fill time (ms) at set levels through the second speed jump. Levels between
 * two points get a straight line; the pairs 9→10 and 29→30 are the jumps.
 */
const FILL_POINTS: readonly (readonly [number, number])[] = [
  [1, 3400],
  [SPEED_FROM - 1, 3400],
  [SPEED_FROM, 3230],
  [SPEED_STEPS[0] - 1, 2840],
  [SPEED_STEPS[0], 2400],
  [ZONE_FROM, 1860],
  [SPEED_STEPS[1] - 1, 1690],
  [SPEED_STEPS[1], 1430],
];

/** After the last point: a slow, smooth climb toward ~1.1 s. */
function tailFill(level: number) {
  const k = Math.max(1, level - SPEED_FROM + 2);
  return (lerp(3300, 1600, ramp(k, 18)) - grind(k) * 40) * 0.85 ** 2;
}

function fillAt(level: number) {
  for (let i = 1; i < FILL_POINTS.length; i++) {
    const [l0, f0] = FILL_POINTS[i - 1];
    const [l1, f1] = FILL_POINTS[i];
    if (level <= l1)
      return l1 === l0 ? f1 : lerp(f0, f1, (level - l0) / (l1 - l0));
  }
  const [last, lastFill] = FILL_POINTS[FILL_POINTS.length - 1];
  return Math.max(900, (tailFill(level) * lastFill) / tailFill(last));
}

const START_ZONE_HALF = 0.08;
const START_CORE = 0.2; // Perfect / Great size before the zone closes in

/** Odds a round at this level rolls a moving zone. */
export function movingChance(level: number) {
  if (level < MOVING_FROM) return 0;
  return clamp(0.08 + (level - MOVING_FROM) * 0.008, 0.08, 0.35);
}
/** Odds a round at this level rolls a mid-fill shrinking zone. */
export function shrinkingChance(level: number) {
  if (level < SHRINKING_FROM) return 0;
  return clamp(0.06 + (level - SHRINKING_FROM) * 0.006, 0.06, 0.28);
}

function passed(steps: readonly number[], level: number) {
  return steps.filter((s) => level >= s).length;
}
/** How many zone step-ups a level has passed. */
export const zoneStepsAt = (level: number) => passed(ZONE_STEPS, level);

/**
 * Infinite increasing difficulty, Flappy Bird style. Two slow rounds, then
 * the meter speeds up every level (with a jump at 10 and 30). Moving zones
 * join at 15; the zone only starts shrinking at 22, with a jump there and at
 * 40, and mid-fill shrinking zones join at 35.
 */
export function makeRound(
  level: number,
  opts: MakeRoundOptions = {},
): RoundConfig {
  const n = Math.max(1, level);
  const rand = opts.rng ?? Math.random;
  const easy = n <= WARMUP_LEVELS;
  const easyT = easy ? (n - 1) / (WARMUP_LEVELS - 1) : 1; // 0 at lvl1 → 1 at the last warm-up
  const zoneOn = n >= ZONE_FROM;

  const zoneLevel = Math.max(1, n - ZONE_FROM + 1);
  const placeLevel = Math.max(1, n - WARMUP_LEVELS);
  const zoneR = ramp(zoneLevel, 15);
  const placeR = ramp(placeLevel, 30);
  const zg = grind(zoneLevel);

  // Faster every level, with jumps at the speed steps
  const fillMs = Math.round(fillAt(n));
  // Wide and still until ZONE_FROM, then the outer Nice tightens first
  let zoneHalf = zoneOn
    ? clamp(
        lerp(START_ZONE_HALF, 0.022, zoneR) - zg * 0.001,
        0.014,
        START_ZONE_HALF,
      )
    : START_ZONE_HALF;

  // Slim Perfect strike; Great is a modest ring — aim, don't spam
  const coreR = zoneOn ? lerp(START_CORE, 1, ramp(zoneLevel, 20)) : START_CORE;
  // Step-ups: a jump on top of the smooth ramp
  const stepZone = STEP_ZONE ** zoneStepsAt(n);
  zoneHalf *= stepZone;

  const perfectHalf = clamp(
    (lerp(0.013, 0.0055, coreR) - zg * 0.0003) * stepZone,
    0.0045,
    0.013,
  );
  // 3× Perfect, so each Great rim above and below it is as tall as the
  // Perfect stripe it frames.
  let greatHalf = Math.max(perfectHalf * 3, perfectHalf + 0.0045);

  // Nice margin outside Great — eaten before the core shrinks
  const niceMargin = zoneOn
    ? clamp(lerp(0.02, 0.004, zoneR) - zg * 0.00045, 0.0035, 0.02)
    : 0.02;
  // The zone's floor still uses the old 2.2× Great, so widening Great never
  // widens the zone; on tight late rounds Great is capped inside it instead.
  zoneHalf = Math.max(
    zoneHalf,
    Math.max(perfectHalf * 2.2, perfectHalf + 0.0045) + niceMargin,
  );
  greatHalf = Math.min(greatHalf, zoneHalf - 0.003);

  const edgePad = easy
    ? lerp(0.08, 0.12, easyT)
    : clamp(lerp(0.12, 0.06, placeR) - grind(placeLevel) * 0.0007, 0.035, 0.12);
  const min = zoneHalf + edgePad;
  const max = 1 - zoneHalf - edgePad * 0.7;

  let target = min + rand() * Math.max(0.01, max - min);
  if (easy) {
    // Keep early targets near the middle so the fat zone covers most taps
    const mid = 0.5;
    const spread = lerp(0.08, 0.18, easyT);
    target = clamp(mid + (rand() - 0.5) * 2 * spread, min, max);
  } else if (opts.previousTarget != null) {
    let tries = 0;
    while (Math.abs(target - opts.previousTarget) < 0.09 && tries < 6) {
      target = min + rand() * Math.max(0.01, max - min);
      tries += 1;
    }
  }

  // Moving / shrinking zones join on their own levels and get common
  const moving = n >= MOVING_FROM && rand() < movingChance(n);
  const shrinkRolled = n >= SHRINKING_FROM && rand() < shrinkingChance(n);

  let targetEnd: number | undefined;
  if (moving) {
    targetEnd = min + rand() * Math.max(0.01, max - min);
    if (Math.abs(targetEnd - target) < 0.12) {
      targetEnd = clamp(target + (rand() > 0.5 ? 0.16 : -0.16), min, max);
    }
  }

  // Never wider than the start: deep in a run the zone can already sit
  // below the Great + 0.004 floor. Then there's nothing left to shrink, so
  // the round is a plain one (and analytics doesn't count it as shrinking).
  const shrinkEnd = Math.min(
    zoneHalf,
    Math.max(greatHalf + 0.004, zoneHalf * lerp(0.85, 0.7, ramp(n, 40))),
  );
  const shrinking = shrinkRolled && shrinkEnd < zoneHalf;
  const zoneHalfEnd = shrinking ? shrinkEnd : undefined;

  // Vary meter size for visual variety (still readable)
  const sizeRoll = rand();
  const meterScale = easy
    ? 1
    : sizeRoll < 0.25
      ? 0.78
      : sizeRoll < 0.5
        ? 0.9
        : sizeRoll < 0.8
          ? 1
          : 1.12;

  return {
    level: n,
    target,
    targetEnd,
    zoneHalf,
    zoneHalfEnd,
    greatHalf,
    perfectHalf,
    fillMs,
    moving,
    shrinking,
    meterScale,
  };
}

export type RoundKind = 'static' | 'moving' | 'shrinking' | 'moving_shrinking';

/** What kind of zone a round has, for analytics. Exactly one per round. */
export function roundKind(
  round: Pick<RoundConfig, 'moving' | 'shrinking'>,
): RoundKind {
  if (round.moving && round.shrinking) return 'moving_shrinking';
  if (round.moving) return 'moving';
  if (round.shrinking) return 'shrinking';
  return 'static';
}

export type LevelBand = 'l1_9' | 'l10_19' | 'l20_29' | 'l30p';

/**
 * Level bands for analytics, so a band's rounds share roughly one speed and
 * zone size. Miss rates are only comparable within one. Names stay fixed
 * across curves; read them together with `difficulty_version`.
 */
export function levelBand(level: number): LevelBand {
  if (level < 10) return 'l1_9';
  if (level < 20) return 'l10_19';
  if (level < 30) return 'l20_29';
  return 'l30p';
}

/** Resolve live zone position/size at fill progress t (0–1). */
export function zoneAt(round: RoundConfig, t: number) {
  const target =
    round.moving && round.targetEnd != null
      ? lerp(round.target, round.targetEnd, t)
      : round.target;
  // Mid-fill shrink only eats the Nice outer ring — Great / Perfect stay put
  const zoneHalf =
    round.shrinking && round.zoneHalfEnd != null
      ? Math.max(
          round.greatHalf + 0.003,
          lerp(round.zoneHalf, round.zoneHalfEnd, t),
        )
      : round.zoneHalf;
  return {
    target,
    zoneHalf,
    greatHalf: round.greatHalf,
    perfectHalf: round.perfectHalf,
  };
}
