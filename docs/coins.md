# Coins and prices

What players earn and what unlocks cost, saved here so each change can be
compared with the last one and with real `game_ended` data. Add a row to the
history for every price, payout or difficulty change, and fill in the actual
numbers once a release has a few weeks of data.

## Target

An average player should need about 60 games for the first skin (Lava), and
each unlock after that about 3× as long as the one before.

## History

Coins a game and the level players die at, for an average player.
"Simulated" comes from `sim:coins` and the curve estimate in the PR (made-up
players); "actual" is the median of `game_ended` for that
`difficulty_version`, from PostHog.

| Date | Change | Difficulty version | First skin | First pack | Simulated coins / level | Simulated games for first skin | Actual coins / level | Actual games for first skin |
|---|---|---|---|---|---|---|---|---|
| 2026-11 | 1.2.4 (live) | 1 | 5,000 | 1,500 | 53 / 21 | ~94 | | |
| 2026-12 | #57: difficulty in stages, cheaper unlocks | 3 | 3,000 | 900 | 61 / 24 (curve estimate) | ~49 | | |
| 2026-12 | Times of Day sky pack, 500 coins (~10 average games), outside the skin and pack ladders | 3 | 3,000 | 500 (skies) | 53 / 21 | ~57 | | |
| 2026-12 | Great band 2.2× → 3× Perfect, so each Great rim is as tall as Perfect; ~17% of the Nice area becomes Great (estimate: 17% of Nice taps moved to Great) | 3 | 3,000 | 500 (skies) | 56 / 21 (estimate) | ~54 | | |

The curve estimate in #57 replays the made-up players with each round missed
as often as an equally hard round (fill speed × zone size) on the 1.2.4 curve.
It ignores moving zones, so treat it as a rough guide.

## Current table

Written by `bun run sim:coins -- --write`. Its players miss at a fixed rate per
level, so it shows price changes but not difficulty changes.

<!-- sim:coins -->
- casual: dies around level 15, 26 coins a game
- average: dies around level 21, 53 coins a game
- good: dies around level 33, 113 coins a game

| Item | Price | casual games | average games | good games |
|---|---|---|---|---|
| Times of Day (skies) | 500 | ~20 | ~10 | ~5 |
| Food (pack) | 900 | ~35 | ~17 | ~8 |
| Space (pack) | 2,700 | ~105 | ~51 | ~24 |
| Lava (skin) | 3,000 | ~116 | ~57 | ~27 |
| Sports (pack) | 8,100 | ~313 | ~153 | ~72 |
| Ice (skin) | 9,000 | ~348 | ~170 | ~80 |
| Legends (pack) | 24,300 | ~939 | ~457 | ~215 |
| Gold (skin) | 27,000 | ~1,043 | ~508 | ~239 |
| Everything | 75,500 | ~2,916 | ~1,420 | ~667 |
<!-- /sim:coins -->
