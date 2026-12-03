# Difficulty curve

Generated from `src/game/levels.ts` by `bun run docs:difficulty`. Don't edit
by hand: change the curve, then run the script. Curve version
3 (`game_ended.difficulty_version`).

## Stages

One new thing at a time, so a player gets used to each before the next:

1. **Levels 1–2: learn the tap.** Slow meter, wide zone, kept near the middle.
2. **From 3: speed.** The meter gets a little faster every level, with a jump at 10. The zone keeps its size.
3. **From 12: moving zones.** Some zones slide while the meter fills, more often each level.
4. **From 22: smaller zone.** The zone, Great and Perfect jump tighter, then keep closing in every level.
5. **Later:** another speed jump at 30, zones that shrink mid-fill from 35, another zone jump at 40.

## Table

Sizes are the full height of each band as a share of the meter. Moving and
Shrinking are the odds a round at that level rolls one. Avg move is how far a
moving zone travels during one fill.

| Level | Fill time | Zone | Great | Perfect | Moving | Avg move | Shrinking | What changes |
|---|---|---|---|---|---|---|---|---|
| 1 | 3.60 s | 16.0% | 5.1% | 2.3% | – | – | – |  |
| 2 | 3.60 s | 16.0% | 5.1% | 2.3% | – | – | – |  |
| 3 | 3.49 s | 16.0% | 5.1% | 2.3% | – | – | – | meter starts speeding up |
| 5 | 3.29 s | 16.0% | 5.1% | 2.3% | – | – | – |  |
| 9 | 2.95 s | 16.0% | 5.1% | 2.3% | – | – | – |  |
| 10 | 2.44 s | 16.0% | 5.1% | 2.3% | – | – | – | **speed jump** |
| 11 | 2.38 s | 16.0% | 5.1% | 2.3% | – | – | – |  |
| 12 | 2.33 s | 16.0% | 5.1% | 2.3% | 8% | 24% | – | moving zones start |
| 15 | 2.17 s | 16.0% | 5.1% | 2.3% | 10% | 25% | – |  |
| 19 | 2.01 s | 16.0% | 5.1% | 2.3% | 14% | 25% | – |  |
| 21 | 1.94 s | 16.0% | 5.1% | 2.3% | 15% | 25% | – |  |
| 22 | 1.90 s | 13.6% | 4.3% | 2.0% | 16% | 26% | – | **zone starts shrinking** |
| 25 | 1.81 s | 11.8% | 4.0% | 1.8% | 18% | 27% | – |  |
| 29 | 1.72 s | 9.9% | 3.6% | 1.6% | 22% | 27% | – |  |
| 30 | 1.44 s | 9.5% | 3.5% | 1.6% | 22% | 27% | – | **speed jump** |
| 34 | 1.38 s | 8.1% | 3.3% | 1.5% | 26% | 28% | – |  |
| 35 | 1.37 s | 7.8% | 3.2% | 1.5% | 26% | 28% | 6% | shrinking zones start |
| 39 | 1.32 s | 6.8% | 3.0% | 1.3% | 30% | 30% | 8% |  |
| 40 | 1.31 s | 5.6% | 2.5% | 1.1% | 30% | 30% | 9% | **zone jump** |
| 45 | 1.26 s | 4.9% | 2.3% | 1.0% | 34% | 29% | 12% |  |
| 50 | 1.23 s | 4.4% | 2.2% | 1.0% | 35% | 30% | 15% |  |
| 60 | 1.18 s | 3.7% | 2.0% | 0.9% | 35% | 31% | 21% |  |
| 75 | 1.14 s | 3.3% | 2.0% | 0.9% | 35% | 30% | 28% |  |
| 100 | 1.12 s | 3.0% | 2.0% | 0.9% | 35% | 31% | 28% |  |
