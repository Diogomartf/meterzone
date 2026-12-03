/**
 * Writes docs/difficulty.md: what each stage of a run looks like, straight
 * from `makeRound`. Run `bun run docs:difficulty` after changing the curve.
 */
import {
  createRng,
  DIFFICULTY_VERSION,
  makeRound,
  MOVING_FROM,
  movingChance,
  SHRINKING_FROM,
  shrinkingChance,
  SPEED_FROM,
  SPEED_STEPS,
  ZONE_FROM,
  ZONE_STEPS,
} from '@/game/levels';

const LEVELS = [
  1, 2, 3, 5, 9, 10, 11, 12, 15, 19, 21, 22, 25, 29, 30, 34, 35, 39, 40, 45, 50,
  60, 75, 100,
];
const SAMPLES = 4000;

const pct = (n: number, digits = 0) => `${(n * 100).toFixed(digits)}%`;
const secs = (ms: number) => `${(ms / 1000).toFixed(2)} s`;

function events(level: number) {
  const out: string[] = [];
  if (level === SPEED_FROM) out.push('meter starts speeding up');
  if ((SPEED_STEPS as readonly number[]).includes(level))
    out.push('**speed jump**');
  if (level === MOVING_FROM) out.push('moving zones start');
  if (level === ZONE_FROM) out.push('**zone starts shrinking**');
  else if ((ZONE_STEPS as readonly number[]).includes(level))
    out.push('**zone jump**');
  if (level === SHRINKING_FROM) out.push('shrinking zones start');
  return out.join(', ');
}

const rows = LEVELS.map((level) => {
  // The curve is the same for every round of a level; only placement and
  // the moving / shrinking rolls are random.
  const r = makeRound(level, { rng: createRng(1) });
  const rng = createRng(level);
  let moves = 0;
  let travel = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const m = makeRound(level, { rng });
    if (m.moving && m.targetEnd != null) {
      moves++;
      travel += Math.abs(m.targetEnd - m.target);
    }
  }
  const avgMove = moves ? travel / moves : 0;
  return [
    String(level),
    secs(r.fillMs),
    pct(r.zoneHalf * 2, 1),
    pct(r.greatHalf * 2, 1),
    pct(r.perfectHalf * 2, 1),
    movingChance(level) ? pct(movingChance(level)) : '–',
    moves ? pct(avgMove) : '–',
    shrinkingChance(level) ? pct(shrinkingChance(level)) : '–',
    events(level),
  ];
});

const header = [
  'Level',
  'Fill time',
  'Zone',
  'Great',
  'Perfect',
  'Moving',
  'Avg move',
  'Shrinking',
  'What changes',
];
const table = [
  `| ${header.join(' | ')} |`,
  `|${header.map(() => '---').join('|')}|`,
  ...rows.map((row) => `| ${row.join(' | ')} |`),
].join('\n');

const doc = `# Difficulty curve

Generated from \`src/game/levels.ts\` by \`bun run docs:difficulty\`. Don't edit
by hand: change the curve, then run the script. Curve version
${DIFFICULTY_VERSION} (\`game_ended.difficulty_version\`).

## Stages

One new thing at a time, so a player gets used to each before the next:

1. **Levels 1–${SPEED_FROM - 1}: learn the tap.** Slow meter, wide zone, kept near the middle.
2. **From ${SPEED_FROM}: speed.** The meter gets a little faster every level, with a jump at ${SPEED_STEPS[0]}. The zone keeps its size.
3. **From ${MOVING_FROM}: moving zones.** Some zones slide while the meter fills, more often each level.
4. **From ${ZONE_FROM}: smaller zone.** The zone, Great and Perfect jump tighter, then keep closing in every level.
5. **Later:** another speed jump at ${SPEED_STEPS[1]}, zones that shrink mid-fill from ${SHRINKING_FROM}, another zone jump at ${ZONE_STEPS[1]}.

## Table

Sizes are the full height of each band as a share of the meter. Moving and
Shrinking are the odds a round at that level rolls one. Avg move is how far a
moving zone travels during one fill.

${table}
`;

await Bun.write('docs/difficulty.md', doc);
console.log(table);
