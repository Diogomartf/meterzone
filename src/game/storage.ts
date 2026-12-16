import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  type AchievementId,
  isAchievementId,
  nextDailyStreak,
  withAchievements,
} from '@/game/achievements';
import {
  avatarPack,
  FREE_AVATAR_PACK,
  isAvatarPackId,
  isValidAvatar,
  packOfEmoji,
  randomAvatar,
} from '@/game/avatars';
import { DEFAULT_SKIN } from '@/game/skins';
import {
  DEFAULT_SKY,
  SKY_PACK_COST,
  isSkyId,
  skyOwned,
  type SkyId,
} from '@/game/sky';
import { REVIEW_PROMPT_MAX } from '@/game/review';
import { migrateTapHintPlays, nextTapHintPlays } from '@/game/tapCoach';
import type {
  AvatarPackId,
  PersistState,
  PlayerAvatar,
  ReviewPromptStatus,
  SkinId,
} from '@/game/types';

const KEY = 'zone-meter:persist-v1';
/**
 * Crash-recovery copy of the TAP coach count. Written after the full blob.
 * Used only when the blob is missing or unreadable — never to raise a
 * parseable blob, or a failed sidecar rollback could permanently keep a
 * higher count.
 */
const TAP_HINT_KEY = 'zone-meter:tap-hint-plays';

type DailyScore = PersistState['dailyBest'];

const EMPTY_DAILY: DailyScore = { date: '', score: 0, level: 0 };

const DEFAULT_STATE: PersistState = {
  highScore: 0,
  coins: 0,
  unlockedSkins: ['toxic'],
  equippedSkin: DEFAULT_SKIN,
  avatar: null,
  avatarPending: false,
  unlockedAvatarPacks: [FREE_AVATAR_PACK],
  skyPackUnlocked: false,
  equippedSky: DEFAULT_SKY,
  bestComboAllTime: 0,
  bestLevel: 0,
  dailyBest: { ...EMPTY_DAILY },
  dailyRecord: { ...EMPTY_DAILY },
  soundMuted: false,
  buttonSoundsEnabled: true,
  hapticsEnabled: true,
  totalRuns: 0,
  reviewPromptStatus: 'none',
  reviewPromptsShown: 0,
  reviewLastPromptAtRuns: 0,
  tapHintPlays: 0,
  dailyRewardDay: '',
  totalPerfects: 0,
  dailyStreak: { day: '', count: 0 },
  earnedAchievements: [],
  reportedAchievements: [],
};

function parseDailyStreak(value: unknown): PersistState['dailyStreak'] {
  const streak = value as Partial<PersistState['dailyStreak']> | null;
  return typeof streak?.day === 'string' && Number.isFinite(streak.count)
    ? { day: streak.day, count: Math.max(0, Number(streak.count)) }
    : { ...DEFAULT_STATE.dailyStreak };
}

function parseAchievements(value: unknown): AchievementId[] {
  return Array.isArray(value) ? value.filter(isAchievementId) : [];
}

function parseReviewPromptStatus(value: unknown): ReviewPromptStatus {
  if (value === 'accepted') return 'accepted';
  return 'none';
}

/** Migrate legacy declined/exhausted into prompts-shown count. */
function parseReviewPromptsShown(parsed: Record<string, unknown>): number {
  if (Number.isFinite(parsed.reviewPromptsShown as number)) {
    return Math.max(
      0,
      Math.min(REVIEW_PROMPT_MAX, Number(parsed.reviewPromptsShown)),
    );
  }
  // Legacy statuses from earlier builds
  const legacy = parsed.reviewPromptStatus;
  if (legacy === 'exhausted') return REVIEW_PROMPT_MAX;
  if (legacy === 'declined') return 1;
  if (legacy === 'accepted') return REVIEW_PROMPT_MAX;
  return 0;
}

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function parseDailyScore(value: Partial<DailyScore> | undefined): DailyScore {
  if (!value) return { ...EMPTY_DAILY };
  return {
    date: value.date ?? '',
    score: Number(value.score) || 0,
    level: Number(value.level) || 0,
  };
}

function betterDaily(a: DailyScore, b: DailyScore): DailyScore {
  if (b.score > a.score) return b;
  if (b.score === a.score && b.level > a.level) return b;
  return a;
}

function parseAvatarPacks(value: unknown): AvatarPackId[] {
  const owned = Array.isArray(value) ? value.filter(isAvatarPackId) : [];
  return [FREE_AVATAR_PACK, ...owned.filter((id) => id !== FREE_AVATAR_PACK)];
}

function freshPersist(): PersistState {
  return {
    ...DEFAULT_STATE,
    unlockedSkins: [...DEFAULT_STATE.unlockedSkins],
    unlockedAvatarPacks: [...DEFAULT_STATE.unlockedAvatarPacks],
  };
}

async function readTapHintSidecar(): Promise<number | null> {
  try {
    const raw = await AsyncStorage.getItem(TAP_HINT_KEY);
    if (raw == null || raw === '') return null;
    const n = Number(raw);
    if (!Number.isFinite(n)) return null;
    return nextTapHintPlays(n, 0);
  } catch {
    return null;
  }
}

/** Sidecar only recovers a missing blob. A present blob is the source of truth. */
async function recoverTapHintPlaysFromSidecar(): Promise<number> {
  const sidecar = await readTapHintSidecar();
  return sidecar ?? 0;
}

export async function loadPersist(): Promise<PersistState> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) {
      const base = freshPersist();
      return {
        ...base,
        tapHintPlays: await recoverTapHintPlaysFromSidecar(),
      };
    }
    const parsed = JSON.parse(raw) as Partial<PersistState>;
    const dailyBest = parseDailyScore(parsed.dailyBest);
    // Migrate older saves that only had dailyBest
    const dailyRecord = parsed.dailyRecord
      ? parseDailyScore(parsed.dailyRecord)
      : dailyBest.score > 0
        ? { ...dailyBest }
        : { ...EMPTY_DAILY };
    return withAchievements({
      ...DEFAULT_STATE,
      ...parsed,
      unlockedSkins: parsed.unlockedSkins?.length
        ? (parsed.unlockedSkins as SkinId[])
        : ['toxic'],
      equippedSkin: parsed.equippedSkin ?? DEFAULT_SKIN,
      avatar: isValidAvatar(parsed.avatar) ? parsed.avatar : null,
      avatarPending: parsed.avatarPending === true,
      unlockedAvatarPacks: parseAvatarPacks(parsed.unlockedAvatarPacks),
      skyPackUnlocked: parsed.skyPackUnlocked === true,
      equippedSky:
        isSkyId(parsed.equippedSky) &&
        skyOwned(parsed.equippedSky, parsed.skyPackUnlocked === true)
          ? parsed.equippedSky
          : DEFAULT_SKY,
      dailyBest,
      dailyRecord: betterDaily(dailyRecord, dailyBest),
      soundMuted: Boolean(parsed.soundMuted),
      buttonSoundsEnabled: parsed.buttonSoundsEnabled !== false,
      hapticsEnabled: parsed.hapticsEnabled !== false,
      bestLevel: Number.isFinite(parsed.bestLevel)
        ? Number(parsed.bestLevel)
        : 0,
      totalRuns: Number.isFinite(parsed.totalRuns)
        ? Math.max(0, Number(parsed.totalRuns))
        : 0,
      reviewPromptStatus: parseReviewPromptStatus(parsed.reviewPromptStatus),
      reviewPromptsShown: parseReviewPromptsShown(
        parsed as Record<string, unknown>,
      ),
      reviewLastPromptAtRuns: Number.isFinite(parsed.reviewLastPromptAtRuns)
        ? Math.max(0, Number(parsed.reviewLastPromptAtRuns))
        : 0,
      tapHintPlays: migrateTapHintPlays(parsed),
      dailyRewardDay:
        typeof parsed.dailyRewardDay === 'string' ? parsed.dailyRewardDay : '',
      totalPerfects: Number.isFinite(parsed.totalPerfects)
        ? Math.max(0, Number(parsed.totalPerfects))
        : 0,
      dailyStreak: parseDailyStreak(parsed.dailyStreak),
      earnedAchievements: parseAchievements(parsed.earnedAchievements),
      reportedAchievements: parseAchievements(parsed.reportedAchievements),
    });
  } catch {
    const base = freshPersist();
    return {
      ...base,
      tapHintPlays: await recoverTapHintPlaysFromSidecar(),
    };
  }
}

let persistChain: Promise<unknown> = Promise.resolve();

function withPersistLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = persistChain.then(fn, fn);
  persistChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export async function setSoundMuted(muted: boolean): Promise<PersistState> {
  return withPersistLock(async () => {
    const prev = await loadPersist();
    const next = { ...prev, soundMuted: muted };
    await savePersist(next);
    return next;
  });
}

export async function setButtonSoundsEnabled(
  enabled: boolean,
): Promise<PersistState> {
  return withPersistLock(async () => {
    const prev = await loadPersist();
    const next = { ...prev, buttonSoundsEnabled: enabled };
    await savePersist(next);
    return next;
  });
}

export async function setHapticsEnabled(
  enabled: boolean,
): Promise<PersistState> {
  return withPersistLock(async () => {
    const prev = await loadPersist();
    const next = { ...prev, hapticsEnabled: enabled };
    await savePersist(next);
    return next;
  });
}

export async function savePersist(state: PersistState): Promise<void> {
  const tapHintPlays = nextTapHintPlays(state.tapHintPlays, 0);
  // Blob first: the blob is the source of truth. The sidecar is only a
  // crash-recovery copy for a missing blob. Writing the sidecar first let a
  // failed blob + failed rollback permanently keep a higher count.
  await AsyncStorage.setItem(KEY, JSON.stringify({ ...state, tapHintPlays }));
  try {
    await AsyncStorage.setItem(TAP_HINT_KEY, String(tapHintPlays));
  } catch {
    // Sidecar is optional once the blob is durable. The next save retries it.
  }
}

/** Wipe all saved progress and return fresh defaults. */
export async function clearPersist(): Promise<PersistState> {
  return withPersistLock(async () => {
    await AsyncStorage.removeItem(TAP_HINT_KEY);
    await AsyncStorage.removeItem(KEY);
    return freshPersist();
  });
}

/**
 * Persist first-play TAP coach progress.
 * Writes the full save blob first, then a crash-recovery sidecar.
 * With no argument, counts one more coached fill. With a count, keeps the
 * higher of disk and that value so an in-flight write cannot go backwards.
 */
export async function recordTapHintPlay(plays?: number): Promise<PersistState> {
  return withPersistLock(async () => {
    const prev = await loadPersist();
    const tapHintPlays =
      plays == null
        ? nextTapHintPlays(prev.tapHintPlays, 1)
        : Math.max(prev.tapHintPlays, nextTapHintPlays(plays, 0));
    if (tapHintPlays === prev.tapHintPlays) return prev;
    const next = { ...prev, tapHintPlays };
    await savePersist(next);
    return next;
  });
}

/**
 * Set the TAP coach count, including lowering it to release an unused slot.
 * Pass `expected` to no-op when disk has already moved on (a newer fill).
 */
export async function restoreTapHintPlays(
  plays: number,
  expected?: number,
): Promise<PersistState> {
  return withPersistLock(async () => {
    const prev = await loadPersist();
    if (expected != null && prev.tapHintPlays !== expected) return prev;
    const tapHintPlays = nextTapHintPlays(plays, 0);
    if (tapHintPlays === prev.tapHintPlays) return prev;
    const next = { ...prev, tapHintPlays };
    await savePersist(next);
    return next;
  });
}

export async function commitRunResult(input: {
  score: number;
  coinsEarned: number;
  bestCombo: number;
  bestLevel: number;
  isDaily: boolean;
  perfects?: number;
  /** Rounds cleared before losing the first life. */
  cleanRounds?: number;
  /**
   * UTC day the run started on. A daily run belongs to that day's challenge
   * even when it ends after midnight. Defaults to today.
   */
  day?: string;
}): Promise<PersistState> {
  return withPersistLock(async () => {
    const prev = await loadPersist();
    const day = input.day ?? todayKey();
    const sameDailyDay = prev.dailyBest.date === day;

    let dailyBest = prev.dailyBest;
    let dailyRecord = prev.dailyRecord;

    // A finished run from an older day than the stored best can still set the
    // all-time daily record, but must not replace a newer day's best.
    if (input.isDaily && day < prev.dailyBest.date) {
      dailyRecord = betterDaily(prev.dailyRecord, {
        date: day,
        score: input.score,
        level: input.bestLevel,
      });
    } else if (input.isDaily) {
      dailyBest = {
        date: day,
        score: sameDailyDay
          ? Math.max(prev.dailyBest.score, input.score)
          : input.score,
        level: sameDailyDay
          ? Math.max(prev.dailyBest.level, input.bestLevel)
          : input.bestLevel,
      };
      dailyRecord = betterDaily(prev.dailyRecord, dailyBest);
    }

    const perfects = input.perfects ?? 0;
    const next: PersistState = {
      ...prev,
      coins: prev.coins + input.coinsEarned,
      bestComboAllTime: Math.max(prev.bestComboAllTime, input.bestCombo),
      // Normal and daily bests are tracked separately
      highScore: input.isDaily
        ? prev.highScore
        : Math.max(prev.highScore, input.score),
      bestLevel: input.isDaily
        ? prev.bestLevel
        : Math.max(prev.bestLevel, input.bestLevel),
      dailyBest,
      dailyRecord,
      totalRuns: (prev.totalRuns ?? 0) + 1,
      totalPerfects: prev.totalPerfects + perfects,
      dailyStreak: input.isDaily
        ? nextDailyStreak(prev.dailyStreak, day)
        : prev.dailyStreak,
      // Coach progress is recorded per fill — do not fold this run's attempts
      // here or an abandoned run's fills would be forgotten, then double-counted.
      tapHintPlays: prev.tapHintPlays,
    };
    const earned = withAchievements(next, {
      perfects,
      cleanRounds: input.cleanRounds,
    });
    await savePersist(earned);
    return earned;
  });
}

/** Records what Game Center accepted, so it's never sent twice. */
export async function markAchievementsReported(
  ids: AchievementId[],
): Promise<PersistState> {
  return withPersistLock(async () => {
    const prev = await loadPersist();
    const next: PersistState = {
      ...prev,
      reportedAchievements: [
        ...prev.reportedAchievements,
        ...ids.filter((id) => !prev.reportedAchievements.includes(id)),
      ],
    };
    await savePersist(next);
    return next;
  });
}

export async function setReviewPromptStatus(
  status: ReviewPromptStatus,
): Promise<PersistState> {
  return withPersistLock(async () => {
    const prev = await loadPersist();
    if (status === 'accepted' && prev.reviewPromptStatus === 'accepted') {
      return prev;
    }
    const next = { ...prev, reviewPromptStatus: status };
    await savePersist(next);
    return next;
  });
}

/**
 * User intentionally opened the review flow (soft prompt or menu).
 * Apple does not tell us if a rating was submitted — treating engage as done
 * stops further auto soft prompts.
 */
export async function markReviewAccepted(): Promise<PersistState> {
  return setReviewPromptStatus('accepted');
}

/** Record a "Not now" — advances ladder and starts the inter-prompt cooldown. */
export async function recordReviewPromptDecline(): Promise<PersistState> {
  return withPersistLock(async () => {
    const prev = await loadPersist();
    if (prev.reviewPromptStatus === 'accepted') return prev;
    const next: PersistState = {
      ...prev,
      reviewPromptStatus: 'none',
      reviewPromptsShown: Math.min(
        REVIEW_PROMPT_MAX,
        (prev.reviewPromptsShown ?? 0) + 1,
      ),
      reviewLastPromptAtRuns: prev.totalRuns,
    };
    await savePersist(next);
    return next;
  });
}

export async function unlockSkin(
  skin: SkinId,
  cost: number,
): Promise<PersistState | null> {
  return withPersistLock(async () => {
    const prev = await loadPersist();
    if (prev.unlockedSkins.includes(skin)) return prev;
    if (prev.coins < cost) return null;
    const next = withAchievements({
      ...prev,
      coins: prev.coins - cost,
      unlockedSkins: [...prev.unlockedSkins, skin],
      equippedSkin: skin,
    });
    await savePersist(next);
    return next;
  });
}

export async function equipSkin(skin: SkinId): Promise<PersistState | null> {
  return withPersistLock(async () => {
    const prev = await loadPersist();
    if (!prev.unlockedSkins.includes(skin)) return null;
    const next = { ...prev, equippedSkin: skin };
    await savePersist(next);
    return next;
  });
}

/** Gives a player with no avatar yet a random free one, once. */
export async function ensureAvatar(
  rng: () => number = Math.random,
): Promise<PersistState> {
  return withPersistLock(async () => {
    const prev = await loadPersist();
    if (prev.avatar) return prev;
    const next = { ...prev, avatar: randomAvatar(rng) };
    await savePersist(next);
    return next;
  });
}

/** Picks an emoji + color; null when the emoji's pack isn't unlocked. */
export async function setAvatar(
  avatar: PlayerAvatar,
): Promise<PersistState | null> {
  return withPersistLock(async () => {
    const prev = await loadPersist();
    const pack = packOfEmoji(avatar.emoji);
    if (!isValidAvatar(avatar) || !pack) return null;
    if (!prev.unlockedAvatarPacks.includes(pack.id)) return null;
    const next = { ...prev, avatar: { ...avatar }, avatarPending: true };
    await savePersist(next);
    return next;
  });
}

/**
 * Clears the pending pick once Game Center has `published`, unless the player
 * picked again while it was uploading.
 */
export async function markAvatarPublished(
  published: PlayerAvatar,
): Promise<PersistState> {
  return withPersistLock(async () => {
    const prev = await loadPersist();
    if (
      !prev.avatarPending ||
      prev.avatar?.emoji !== published.emoji ||
      prev.avatar.color !== published.color
    ) {
      return prev;
    }
    const next = { ...prev, avatarPending: false };
    await savePersist(next);
    return next;
  });
}

/** Spends coins on an emoji pack; null when the player can't afford it. */
export async function unlockAvatarPack(
  id: AvatarPackId,
): Promise<PersistState | null> {
  return withPersistLock(async () => {
    const prev = await loadPersist();
    if (prev.unlockedAvatarPacks.includes(id)) return prev;
    const { cost } = avatarPack(id);
    if (prev.coins < cost) return null;
    const next: PersistState = {
      ...prev,
      coins: prev.coins - cost,
      unlockedAvatarPacks: [...prev.unlockedAvatarPacks, id],
    };
    await savePersist(next);
    return next;
  });
}

/** Spends coins on the Times of Day pack; null when the player can't afford it. */
export async function unlockSkyPack(): Promise<PersistState | null> {
  return withPersistLock(async () => {
    const prev = await loadPersist();
    if (prev.skyPackUnlocked) return prev;
    if (prev.coins < SKY_PACK_COST) return null;
    const next: PersistState = {
      ...prev,
      coins: prev.coins - SKY_PACK_COST,
      skyPackUnlocked: true,
    };
    await savePersist(next);
    return next;
  });
}

/** Sets Toxic's backdrop; null when the sky isn't owned. */
export async function equipSky(id: SkyId): Promise<PersistState | null> {
  return withPersistLock(async () => {
    const prev = await loadPersist();
    if (!skyOwned(id, prev.skyPackUnlocked)) return null;
    const next = { ...prev, equippedSky: id };
    await savePersist(next);
    return next;
  });
}

/** Seed for a day's shared daily sequence — today unless a run's day is given. */
export function dailySeed(day: string = todayKey()): number {
  const d = day;
  let h = 2166136261;
  for (let i = 0; i < d.length; i++) {
    h ^= d.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Pays a top-ten daily finish once. Null when that day — or a later one — was
 * already paid, so re-checking on every launch never pays twice.
 */
export async function claimDailyReward(
  day: string,
  coins: number,
  rank?: number,
): Promise<PersistState | null> {
  return withPersistLock(async () => {
    const prev = await loadPersist();
    if (coins <= 0 || day <= prev.dailyRewardDay) return null;
    const next = withAchievements(
      { ...prev, coins: prev.coins + coins, dailyRewardDay: day },
      { dailyRank: rank },
    );
    await savePersist(next);
    return next;
  });
}

export { todayKey };
