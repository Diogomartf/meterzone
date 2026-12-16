import { beforeEach, describe, expect, test } from 'bun:test';

import { REVIEW_PROMPT_MAX } from '@/game/review';
import {
  claimDailyReward,
  clearPersist,
  commitRunResult,
  dailySeed,
  ensureAvatar,
  equipSkin,
  equipSky,
  loadPersist,
  markAchievementsReported,
  markAvatarPublished,
  markReviewAccepted,
  recordReviewPromptDecline,
  recordTapHintPlay,
  restoreTapHintPlays,
  savePersist,
  setAvatar,
  setButtonSoundsEnabled,
  setHapticsEnabled,
  setSoundMuted,
  todayKey,
  unlockAvatarPack,
  unlockSkin,
  unlockSkyPack,
} from '@/game/storage';
import { AVATAR_COLORS, avatarPack } from '@/game/avatars';
import { TAP_HINT_PLAYS } from '@/game/tapCoach';
import { SKINS } from '@/game/skins';
import { SKY_PACK_COST } from '@/game/sky';

import {
  readAsyncStorage,
  resetAsyncStorage,
  seedAsyncStorage,
  failNextAsyncStorageSetItem,
} from './setup';

/** Must match the keys in storage.ts. */
const KEY = 'zone-meter:persist-v1';
const TAP_HINT_KEY = 'zone-meter:tap-hint-plays';

const seed = (value: unknown) => seedAsyncStorage(KEY, JSON.stringify(value));

beforeEach(() => {
  resetAsyncStorage();
});

describe('loadPersist defaults', () => {
  test('an empty install gets sane defaults', async () => {
    const s = await loadPersist();
    expect(s.highScore).toBe(0);
    expect(s.totalRuns).toBe(0);
    expect(s.hapticsEnabled).toBe(true);
    expect(s.buttonSoundsEnabled).toBe(true);
    expect(s.soundMuted).toBe(false);
    expect(s.unlockedSkins).toEqual(['toxic']);
    expect(s.reviewPromptStatus).toBe('none');
    expect(s.reviewPromptsShown).toBe(0);
    expect(s.tapHintPlays).toBe(0);
  });

  test('corrupt JSON falls back to defaults instead of throwing', async () => {
    seedAsyncStorage(KEY, '{ this is not json');
    const s = await loadPersist();
    expect(s.highScore).toBe(0);
    expect(s.unlockedSkins).toEqual(['toxic']);
  });

  test('an unreadable blob still recovers the sidecar coach count', async () => {
    seedAsyncStorage(KEY, '{ this is not json');
    seedAsyncStorage(TAP_HINT_KEY, '2');
    expect((await loadPersist()).tapHintPlays).toBe(2);
  });

  test('defaults are not shared between loads', async () => {
    const a = await loadPersist();
    a.unlockedSkins.push('lava');
    const b = await loadPersist();
    expect(b.unlockedSkins).toEqual(['toxic']);
  });

  test('an empty unlockedSkins array is repaired', async () => {
    seed({ unlockedSkins: [] });
    expect((await loadPersist()).unlockedSkins).toEqual(['toxic']);
  });
});

describe('loadPersist review-prompt migration', () => {
  test("legacy 'declined' becomes one prompt shown", async () => {
    seed({ reviewPromptStatus: 'declined' });
    const s = await loadPersist();
    expect(s.reviewPromptsShown).toBe(1);
    expect(s.reviewPromptStatus).toBe('none');
  });

  test("legacy 'exhausted' maxes out the ladder", async () => {
    seed({ reviewPromptStatus: 'exhausted' });
    const s = await loadPersist();
    expect(s.reviewPromptsShown).toBe(REVIEW_PROMPT_MAX);
    expect(s.reviewPromptStatus).toBe('none');
  });

  test("legacy 'accepted' is preserved and maxes the ladder", async () => {
    seed({ reviewPromptStatus: 'accepted' });
    const s = await loadPersist();
    expect(s.reviewPromptStatus).toBe('accepted');
    expect(s.reviewPromptsShown).toBe(REVIEW_PROMPT_MAX);
  });

  test('an unknown status degrades to none', async () => {
    seed({ reviewPromptStatus: 'something-else' });
    expect((await loadPersist()).reviewPromptStatus).toBe('none');
  });

  test('an explicit count wins over the legacy status', async () => {
    seed({ reviewPromptStatus: 'exhausted', reviewPromptsShown: 1 });
    expect((await loadPersist()).reviewPromptsShown).toBe(1);
  });

  test('an out-of-range count is clamped', async () => {
    seed({ reviewPromptsShown: 99 });
    expect((await loadPersist()).reviewPromptsShown).toBe(REVIEW_PROMPT_MAX);
    seed({ reviewPromptsShown: -5 });
    expect((await loadPersist()).reviewPromptsShown).toBe(0);
  });
});

describe('loadPersist tap-hint migration', () => {
  test('a veteran save without a count skips the coach', async () => {
    seed({ totalRuns: 6, highScore: 400 });
    expect((await loadPersist()).tapHintPlays).toBe(TAP_HINT_PLAYS);
  });

  test('a fresh save without a count still gets the coach', async () => {
    seed({ highScore: 0, totalRuns: 0 });
    expect((await loadPersist()).tapHintPlays).toBe(0);
  });

  test('an explicit count is kept even for veterans', async () => {
    seed({ tapHintPlays: 1, totalRuns: 4, highScore: 900 });
    expect((await loadPersist()).tapHintPlays).toBe(1);
  });
});

describe('loadPersist dailyRecord migration', () => {
  test('an older save with only dailyBest back-fills dailyRecord', async () => {
    seed({ dailyBest: { date: '2026-01-01', score: 900, level: 12 } });
    const s = await loadPersist();
    expect(s.dailyRecord).toEqual({
      date: '2026-01-01',
      score: 900,
      level: 12,
    });
  });

  test('an older save with no daily score leaves dailyRecord empty', async () => {
    seed({ dailyBest: { date: '', score: 0, level: 0 } });
    expect((await loadPersist()).dailyRecord).toEqual({
      date: '',
      score: 0,
      level: 0,
    });
  });

  test('a dailyBest better than the stored record is promoted', async () => {
    seed({
      dailyBest: { date: '2026-02-02', score: 5000, level: 40 },
      dailyRecord: { date: '2026-01-01', score: 900, level: 12 },
    });
    expect((await loadPersist()).dailyRecord.score).toBe(5000);
  });

  test('a standing record beats a weaker dailyBest', async () => {
    seed({
      dailyBest: { date: '2026-02-02', score: 100, level: 3 },
      dailyRecord: { date: '2026-01-01', score: 900, level: 12 },
    });
    expect((await loadPersist()).dailyRecord.score).toBe(900);
  });

  test('an equal score is broken by level', async () => {
    seed({
      dailyBest: { date: '2026-02-02', score: 900, level: 20 },
      dailyRecord: { date: '2026-01-01', score: 900, level: 12 },
    });
    const record = (await loadPersist()).dailyRecord;
    expect(record.level).toBe(20);
    expect(record.date).toBe('2026-02-02');
  });

  test('malformed daily fields coerce to zero rather than NaN', async () => {
    seed({ dailyBest: { date: '2026-01-01', score: 'oops', level: null } });
    const s = await loadPersist();
    expect(s.dailyBest.score).toBe(0);
    expect(s.dailyBest.level).toBe(0);
  });
});

describe('commitRunResult', () => {
  test('a normal run raises highScore and bestLevel', async () => {
    const s = await commitRunResult({
      score: 1200,
      coinsEarned: 10,
      bestCombo: 6,
      bestLevel: 14,
      isDaily: false,
    });
    expect(s.highScore).toBe(1200);
    expect(s.bestLevel).toBe(14);
    expect(s.bestComboAllTime).toBe(6);
    expect(s.coins).toBe(10);
    expect(s.totalRuns).toBe(1);
  });

  test('a weaker run never lowers a standing best', async () => {
    await commitRunResult({
      score: 1200,
      coinsEarned: 0,
      bestCombo: 6,
      bestLevel: 14,
      isDaily: false,
    });
    const s = await commitRunResult({
      score: 30,
      coinsEarned: 0,
      bestCombo: 1,
      bestLevel: 2,
      isDaily: false,
    });
    expect(s.highScore).toBe(1200);
    expect(s.bestLevel).toBe(14);
    expect(s.bestComboAllTime).toBe(6);
    expect(s.totalRuns).toBe(2);
  });

  test('daily and normal bests are tracked separately', async () => {
    const s = await commitRunResult({
      score: 4000,
      coinsEarned: 0,
      bestCombo: 3,
      bestLevel: 30,
      isDaily: true,
    });
    expect(s.highScore).toBe(0);
    expect(s.bestLevel).toBe(0);
    expect(s.dailyBest.score).toBe(4000);
    expect(s.dailyBest.date).toBe(todayKey());
    expect(s.dailyRecord.score).toBe(4000);
  });

  test('a stale daily best is replaced rather than maxed', async () => {
    seed({ dailyBest: { date: '2020-01-01', score: 9999, level: 80 } });
    const s = await commitRunResult({
      score: 10,
      coinsEarned: 0,
      bestCombo: 0,
      bestLevel: 1,
      isDaily: true,
    });
    // Yesterday's 9999 must not carry into today's board...
    expect(s.dailyBest.score).toBe(10);
    expect(s.dailyBest.date).toBe(todayKey());
    // ...but it is still the all-time daily record.
    expect(s.dailyRecord.score).toBe(9999);
  });

  test('same-day daily runs keep the best of the day', async () => {
    await commitRunResult({
      score: 500,
      coinsEarned: 0,
      bestCombo: 0,
      bestLevel: 5,
      isDaily: true,
    });
    const s = await commitRunResult({
      score: 200,
      coinsEarned: 0,
      bestCombo: 0,
      bestLevel: 2,
      isDaily: true,
    });
    expect(s.dailyBest.score).toBe(500);
    expect(s.dailyBest.level).toBe(5);
  });

  test('coins and totalRuns accumulate across runs', async () => {
    for (let i = 0; i < 5; i++) {
      await commitRunResult({
        score: 1,
        coinsEarned: 3,
        bestCombo: 0,
        bestLevel: 1,
        isDaily: false,
      });
    }
    const s = await loadPersist();
    expect(s.coins).toBe(15);
    expect(s.totalRuns).toBe(5);
  });

  test('the result is persisted, not just returned', async () => {
    await commitRunResult({
      score: 777,
      coinsEarned: 0,
      bestCombo: 0,
      bestLevel: 9,
      isDaily: false,
    });
    expect((await loadPersist()).highScore).toBe(777);
    expect(readAsyncStorage(KEY)).toContain('777');
  });

  test('does not fold this run into the TAP coach count', async () => {
    await recordTapHintPlay();
    await recordTapHintPlay();
    const ended = await commitRunResult({
      score: 10,
      coinsEarned: 0,
      bestCombo: 0,
      bestLevel: 2,
      isDaily: false,
    });
    expect(ended.tapHintPlays).toBe(2);
  });
});

describe('recordTapHintPlay', () => {
  test('advances one fill at a time and caps at TAP_HINT_PLAYS', async () => {
    expect((await recordTapHintPlay()).tapHintPlays).toBe(1);
    expect((await recordTapHintPlay()).tapHintPlays).toBe(2);
    expect((await recordTapHintPlay()).tapHintPlays).toBe(TAP_HINT_PLAYS);
    expect((await recordTapHintPlay()).tapHintPlays).toBe(TAP_HINT_PLAYS);
  });

  test('survives an abandoned run that never reaches game over', async () => {
    await recordTapHintPlay();
    await recordTapHintPlay();
    expect((await loadPersist()).tapHintPlays).toBe(2);
    expect(readAsyncStorage(KEY)).toContain('"tapHintPlays":2');
  });

  test('an explicit count never lowers a higher disk value', async () => {
    await recordTapHintPlay(2);
    expect((await recordTapHintPlay(1)).tapHintPlays).toBe(2);
    expect((await recordTapHintPlay(5)).tapHintPlays).toBe(TAP_HINT_PLAYS);
    expect((await recordTapHintPlay(99)).tapHintPlays).toBe(TAP_HINT_PLAYS);
  });

  test('a sidecar count survives if the full save blob never lands', async () => {
    await recordTapHintPlay();
    await recordTapHintPlay();
    expect(readAsyncStorage(TAP_HINT_KEY)).toBe('2');
    resetAsyncStorage();
    seedAsyncStorage(TAP_HINT_KEY, '2');
    expect((await loadPersist()).tapHintPlays).toBe(2);
  });

  test('a failed blob write never advances the sidecar', async () => {
    failNextAsyncStorageSetItem(KEY);
    await expect(recordTapHintPlay()).rejects.toThrow(
      'AsyncStorage setItem failed',
    );
    expect(readAsyncStorage(TAP_HINT_KEY)).toBeUndefined();
    expect((await loadPersist()).tapHintPlays).toBe(0);
  });

  test('a failed blob write leaves the previous sidecar count in place', async () => {
    await recordTapHintPlay();
    failNextAsyncStorageSetItem(KEY);
    await expect(recordTapHintPlay()).rejects.toThrow(
      'AsyncStorage setItem failed',
    );
    expect(readAsyncStorage(TAP_HINT_KEY)).toBe('1');
    expect((await loadPersist()).tapHintPlays).toBe(1);
  });

  test('a parseable blob wins over a higher stale sidecar', async () => {
    await recordTapHintPlay();
    await recordTapHintPlay();
    seedAsyncStorage(TAP_HINT_KEY, '3');
    expect((await loadPersist()).tapHintPlays).toBe(2);
  });

  test('a failed sidecar write does not drop a durable blob count', async () => {
    await recordTapHintPlay();
    failNextAsyncStorageSetItem(TAP_HINT_KEY);
    const saved = await recordTapHintPlay();
    expect(saved.tapHintPlays).toBe(2);
    expect(JSON.parse(readAsyncStorage(KEY)!).tapHintPlays).toBe(2);
    expect(readAsyncStorage(TAP_HINT_KEY)).toBe('1');
    expect((await loadPersist()).tapHintPlays).toBe(2);
  });
});

describe('restoreTapHintPlays', () => {
  test('can lower the count to release an unused slot', async () => {
    await recordTapHintPlay(2);
    expect((await restoreTapHintPlays(1)).tapHintPlays).toBe(1);
    expect((await loadPersist()).tapHintPlays).toBe(1);
    expect(readAsyncStorage(TAP_HINT_KEY)).toBe('1');
  });

  test('does not lower the count when disk has already moved on', async () => {
    await recordTapHintPlay(2);
    expect((await restoreTapHintPlays(0, 1)).tapHintPlays).toBe(2);
    expect((await loadPersist()).tapHintPlays).toBe(2);
  });
});

describe('review persistence', () => {
  test('markReviewAccepted is sticky', async () => {
    await markReviewAccepted();
    expect((await loadPersist()).reviewPromptStatus).toBe('accepted');
    await recordReviewPromptDecline();
    expect((await loadPersist()).reviewPromptStatus).toBe('accepted');
  });

  test('a decline advances the ladder and records the run count', async () => {
    await commitRunResult({
      score: 1,
      coinsEarned: 0,
      bestCombo: 0,
      bestLevel: 1,
      isDaily: false,
    });
    const s = await recordReviewPromptDecline();
    expect(s.reviewPromptsShown).toBe(1);
    expect(s.reviewLastPromptAtRuns).toBe(1);
  });

  test('declines never exceed the cap', async () => {
    for (let i = 0; i < 10; i++) await recordReviewPromptDecline();
    expect((await loadPersist()).reviewPromptsShown).toBe(REVIEW_PROMPT_MAX);
  });
});

describe('settings toggles', () => {
  test('sound and haptics round-trip through storage', async () => {
    expect((await setSoundMuted(true)).soundMuted).toBe(true);
    expect((await loadPersist()).soundMuted).toBe(true);
    expect((await setHapticsEnabled(false)).hapticsEnabled).toBe(false);
    expect((await loadPersist()).hapticsEnabled).toBe(false);
    expect((await setButtonSoundsEnabled(false)).buttonSoundsEnabled).toBe(
      false,
    );
    expect((await loadPersist()).buttonSoundsEnabled).toBe(false);
  });

  test('toggling one setting preserves the other', async () => {
    await setSoundMuted(true);
    await setHapticsEnabled(false);
    await setButtonSoundsEnabled(false);
    const s = await loadPersist();
    expect(s.soundMuted).toBe(true);
    expect(s.hapticsEnabled).toBe(false);
    expect(s.buttonSoundsEnabled).toBe(false);
  });
});

describe('unlockSkin and equipSkin', () => {
  test('unlocks, spends coins, and equips the new look', async () => {
    // Priced off the skin itself so retuning costs can't rot this test.
    const bank = SKINS.lava.cost + 30;
    seed({ coins: bank, unlockedSkins: ['toxic'], equippedSkin: 'toxic' });
    const unlocked = await unlockSkin('lava', SKINS.lava.cost);
    expect(unlocked).not.toBeNull();
    expect(unlocked!.coins).toBe(bank - SKINS.lava.cost);
    expect(unlocked!.unlockedSkins).toEqual(['toxic', 'lava']);
    expect(unlocked!.equippedSkin).toBe('lava');
    expect((await loadPersist()).equippedSkin).toBe('lava');
  });

  test('refuses when coins are short', async () => {
    seed({ coins: SKINS.lava.cost - 1, unlockedSkins: ['toxic'] });
    expect(await unlockSkin('lava', SKINS.lava.cost)).toBeNull();
    const s = await loadPersist();
    expect(s.coins).toBe(SKINS.lava.cost - 1);
    expect(s.unlockedSkins).toEqual(['toxic']);
  });

  test('re-unlocking an owned skin is a no-op', async () => {
    seed({
      coins: SKINS.lava.cost + 180,
      unlockedSkins: ['toxic', 'lava'],
      equippedSkin: 'toxic',
    });
    const again = await unlockSkin('lava', SKINS.lava.cost);
    expect(again!.coins).toBe(SKINS.lava.cost + 180);
    expect(again!.equippedSkin).toBe('toxic');
  });

  test('equip only works for unlocked skins', async () => {
    seed({ unlockedSkins: ['toxic', 'lava'], equippedSkin: 'toxic' });
    expect((await equipSkin('lava'))!.equippedSkin).toBe('lava');
    expect(await equipSkin('gold')).toBeNull();
    expect((await loadPersist()).equippedSkin).toBe('lava');
  });
});

describe('unlockSkyPack and equipSky', () => {
  test('a new save has only classic', async () => {
    const s = await loadPersist();
    expect(s.skyPackUnlocked).toBe(false);
    expect(s.equippedSky).toBe('classic');
    expect(await equipSky('night')).toBeNull();
  });

  test('buying the pack spends coins and opens every sky', async () => {
    seed({ coins: SKY_PACK_COST + 40 });
    const bought = await unlockSkyPack();
    expect(bought!.coins).toBe(40);
    expect(bought!.skyPackUnlocked).toBe(true);
    expect(bought!.equippedSky).toBe('classic');
    expect((await equipSky('night'))!.equippedSky).toBe('night');
    expect((await loadPersist()).equippedSky).toBe('night');
  });

  test('refuses when coins are short, and never charges twice', async () => {
    seed({ coins: SKY_PACK_COST - 1 });
    expect(await unlockSkyPack()).toBeNull();
    seed({ coins: SKY_PACK_COST, skyPackUnlocked: true });
    expect((await unlockSkyPack())!.coins).toBe(SKY_PACK_COST);
  });

  test('a save with a sky it does not own falls back to classic', async () => {
    seed({ equippedSky: 'dusk', skyPackUnlocked: false });
    expect((await loadPersist()).equippedSky).toBe('classic');
    seed({ equippedSky: 'mars', skyPackUnlocked: true });
    expect((await loadPersist()).equippedSky).toBe('classic');
  });
});

describe('clearPersist', () => {
  test('wipes progress and returns fresh defaults', async () => {
    await commitRunResult({
      score: 5000,
      coinsEarned: 50,
      bestCombo: 9,
      bestLevel: 40,
      isDaily: false,
    });
    const cleared = await clearPersist();
    expect(cleared.highScore).toBe(0);
    expect(cleared.coins).toBe(0);
    expect(cleared.totalRuns).toBe(0);
    expect(cleared.tapHintPlays).toBe(0);
    expect(readAsyncStorage(KEY)).toBeUndefined();
    expect(readAsyncStorage(TAP_HINT_KEY)).toBeUndefined();
    expect((await loadPersist()).highScore).toBe(0);
  });
});

describe('savePersist round-trip', () => {
  test('a saved state loads back unchanged', async () => {
    const original = await loadPersist();
    const edited = { ...original, highScore: 4242, bestLevel: 33 };
    await savePersist(edited);
    const reloaded = await loadPersist();
    expect(reloaded.highScore).toBe(4242);
    expect(reloaded.bestLevel).toBe(33);
  });
});

describe('todayKey and dailySeed', () => {
  test('todayKey is an ISO calendar date', () => {
    expect(todayKey()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  test('dailySeed is stable within a day and a valid uint32', () => {
    const a = dailySeed();
    const b = dailySeed();
    expect(a).toBe(b);
    expect(Number.isInteger(a)).toBe(true);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThanOrEqual(0xffffffff);
  });
});

describe('avatars', () => {
  test('a fresh save has no avatar and only the free pack', async () => {
    const s = await loadPersist();
    expect(s.avatar).toBeNull();
    expect(s.unlockedAvatarPacks).toEqual(['animals']);
  });

  test('ensureAvatar picks one once and keeps it', async () => {
    const first = await ensureAvatar(() => 0);
    expect(first.avatar).not.toBeNull();
    const again = await ensureAvatar(() => 0.99);
    expect(again.avatar).toEqual(first.avatar);
  });

  test('setAvatar refuses emoji from a locked pack', async () => {
    seed({ coins: 0 });
    expect(
      await setAvatar({ emoji: '🍕', color: AVATAR_COLORS[0] }),
    ).toBeNull();
    const ok = await setAvatar({ emoji: '🐼', color: AVATAR_COLORS[1] });
    expect(ok!.avatar).toEqual({ emoji: '🐼', color: AVATAR_COLORS[1] });
  });

  test('unlockAvatarPack spends coins and opens the pack', async () => {
    const { cost } = avatarPack('food');
    seed({ coins: cost + 5 });
    const next = await unlockAvatarPack('food');
    expect(next!.coins).toBe(5);
    expect(next!.unlockedAvatarPacks).toEqual(['animals', 'food']);
    expect(
      (await setAvatar({ emoji: '🍕', color: AVATAR_COLORS[0] }))!.avatar!
        .emoji,
    ).toBe('🍕');
  });

  test('unlockAvatarPack refuses when coins are short', async () => {
    seed({ coins: avatarPack('space').cost - 1 });
    expect(await unlockAvatarPack('space')).toBeNull();
    expect((await loadPersist()).unlockedAvatarPacks).toEqual(['animals']);
  });

  test('a picked avatar stays pending until published', async () => {
    const random = await ensureAvatar(() => 0);
    expect(random.avatarPending).toBe(false);
    const panda = { emoji: '🐼', color: AVATAR_COLORS[1] };
    expect((await setAvatar(panda))!.avatarPending).toBe(true);
    expect((await markAvatarPublished(panda)).avatarPending).toBe(false);
  });

  test('a newer pick stays pending when an older upload lands', async () => {
    const panda = { emoji: '🐼', color: AVATAR_COLORS[1] };
    await setAvatar(panda);
    await setAvatar({ emoji: '🐸', color: AVATAR_COLORS[1] });
    expect((await markAvatarPublished(panda)).avatarPending).toBe(true);
  });

  test('drops unknown packs and invalid avatars from old saves', async () => {
    seed({
      unlockedAvatarPacks: ['food', 'bogus'],
      avatar: { emoji: '🫠', color: '#000' },
    });
    const s = await loadPersist();
    expect(s.unlockedAvatarPacks).toEqual(['animals', 'food']);
    expect(s.avatar).toBeNull();
  });
});

describe('daily runs that cross midnight UTC', () => {
  const run = (score: number, day: string) =>
    commitRunResult({
      score,
      coinsEarned: 0,
      bestCombo: 0,
      bestLevel: 3,
      isDaily: true,
      day,
    });

  test("a run started yesterday is not recorded as today's best", async () => {
    const today = todayKey();
    const yesterday = new Date(Date.parse(`${today}T00:00:00Z`) - 86_400_000)
      .toISOString()
      .slice(0, 10);
    const next = await run(500, yesterday);
    expect(next.dailyBest.date).toBe(yesterday);
    expect(next.dailyBest.date).not.toBe(today);
  });

  test("an older day's run never overwrites a newer day's best", async () => {
    seed({ dailyBest: { date: '2026-10-27', score: 100, level: 2 } });
    const next = await run(900, '2026-10-26');
    expect(next.dailyBest).toEqual({
      date: '2026-10-27',
      score: 100,
      level: 2,
    });
    // …but it still counts toward the all-time daily record.
    expect(next.dailyRecord.score).toBe(900);
    expect(next.dailyRecord.date).toBe('2026-10-26');
  });

  test("dailySeed follows the run's day, not the clock", () => {
    expect(dailySeed(todayKey())).toBe(dailySeed());
    expect(dailySeed('2026-10-26')).not.toBe(dailySeed('2026-10-27'));
  });
});

describe('daily rewards', () => {
  test('pays a finished day once', async () => {
    seed({ coins: 40 });
    const paid = await claimDailyReward('2026-10-27', 300);
    expect(paid!.coins).toBe(340);
    expect(paid!.dailyRewardDay).toBe('2026-10-27');
    expect(await claimDailyReward('2026-10-27', 300)).toBeNull();
    expect((await loadPersist()).coins).toBe(340);
  });

  test('never pays a day older than the last one paid', async () => {
    seed({ coins: 0, dailyRewardDay: '2026-10-27' });
    expect(await claimDailyReward('2026-10-26', 500)).toBeNull();
    expect((await claimDailyReward('2026-10-28', 100))!.coins).toBe(100);
  });

  test('old saves start with nothing paid', async () => {
    seed({ coins: 5 });
    expect((await loadPersist()).dailyRewardDay).toBe('');
  });
});

describe('achievements', () => {
  const run = {
    score: 100,
    coinsEarned: 0,
    bestCombo: 0,
    bestLevel: 1,
    isDaily: false,
  };

  test('existing saves get credit for past progress on load', async () => {
    await savePersist({
      ...(await loadPersist()),
      totalRuns: 120,
      bestLevel: 31,
    });
    const { earnedAchievements } = await loadPersist();
    expect(earnedAchievements).toContain('meterzone.games.100');
    expect(earnedAchievements).toContain('meterzone.level.30');
    expect(earnedAchievements).not.toContain('meterzone.games.1000');
  });

  test('a run adds its Perfects and keeps one-run achievements', async () => {
    await commitRunResult({ ...run, perfects: 10, cleanRounds: 20 });
    const s = await commitRunResult({ ...run, perfects: 2 });
    expect(s.totalPerfects).toBe(12);
    expect(s.earnedAchievements).toContain('meterzone.perfect.first');
    expect(s.earnedAchievements).toContain('meterzone.perfect.run10');
    expect(s.earnedAchievements).toContain('meterzone.clean.20');
  });

  test('only daily runs move the daily streak', async () => {
    await commitRunResult({ ...run, isDaily: true, day: '2026-11-01' });
    await commitRunResult({ ...run, isDaily: false, day: '2026-11-02' });
    const s = await commitRunResult({
      ...run,
      isDaily: true,
      day: '2026-11-02',
    });
    expect(s.dailyStreak).toEqual({ day: '2026-11-02', count: 2 });
  });

  test('a daily reward carries its rank', async () => {
    const s = await claimDailyReward('2026-11-01', 500, 1);
    expect(s?.earnedAchievements).toContain('meterzone.daily.first_place');
  });

  test('reported achievements stop being pending and survive a reload', async () => {
    await commitRunResult({ ...run, perfects: 1 });
    await markAchievementsReported(['meterzone.perfect.first']);
    await markAchievementsReported(['meterzone.perfect.first']);
    expect((await loadPersist()).reportedAchievements).toEqual([
      'meterzone.perfect.first',
    ]);
  });

  test('unknown ids in a save are dropped', async () => {
    await savePersist({
      ...(await loadPersist()),
      earnedAchievements: ['nope'] as never[],
    });
    expect((await loadPersist()).earnedAchievements).toEqual([]);
  });
});
