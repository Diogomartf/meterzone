import type { LevelBand, RoundKind } from '@/game/levels';
import type { AchievementId } from '@/game/achievements';
import type { SkyId } from '@/game/sky';

export type RoundResult = 'perfect' | 'zone' | 'near' | 'miss';
export type RoundLabel =
  'Perfect' | 'Great' | 'Good' | 'Nice' | 'Close' | 'Miss';

export type RoundConfig = {
  level: number;
  /** Target center as 0–1 from bottom */
  target: number;
  /** Optional second target for moving zone */
  targetEnd?: number;
  /** Half-width of the outer Nice band (full passable zone) at start (0–1) */
  zoneHalf: number;
  /** Half-width at end of fill if shrinking */
  zoneHalfEnd?: number;
  /** Half-width of the Great band (between Nice and Perfect) (0–1) */
  greatHalf: number;
  /** Half-width of the Perfect bullseye (0–1) */
  perfectHalf: number;
  /** Fill duration in ms */
  fillMs: number;
  /** Whether zone moves during the fill */
  moving: boolean;
  /** Whether zone shrinks during the fill */
  shrinking: boolean;
  /** Visual meter scale (height/width), ~0.72–1.15 */
  meterScale: number;
};

export type RoundOutcome = {
  result: RoundResult;
  label: RoundLabel;
  fill: number;
  /** Points before combo */
  basePoints: number;
  /** Points after combo */
  points: number;
  distance: number;
  combo: number;
  multiplier: number;
  coins: number;
  /** True when this miss/near should cost a life */
  costsLife: boolean;
};

export type SessionStats = {
  attempts: number;
  hits: number;
  perfects: number;
  misses: number;
  /** Rounds cleared before losing the first life. */
  cleanRounds: number;
  bestCombo: number;
  coinsEarned: number;
  /**
   * Rounds played and lives lost, per round kind and level band, keyed
   * `moving_l20_29`. Only kinds and bands that came up are present.
   */
  roundTally: Partial<
    Record<RoundTallyKey, { rounds: number; misses: number }>
  >;
};

export type RoundTallyKey = `${RoundKind}_${LevelBand}`;

export type SkinId = 'toxic' | 'lava' | 'ice' | 'gold';

export type AvatarPackId = 'animals' | 'food' | 'space' | 'sports' | 'legends';

/** The player's leaderboard avatar — an emoji on a colored disc. */
export type PlayerAvatar = { emoji: string; color: string };

/**
 * Soft review prompt — native Store Review only after `accepted`.
 * At most a few spaced asks (see REVIEW_PROMPT_MILESTONES); always + high score.
 */
export type ReviewPromptStatus = 'none' | 'accepted';

export type PersistState = {
  highScore: number;
  coins: number;
  unlockedSkins: SkinId[];
  equippedSkin: SkinId;
  /** Chosen leaderboard avatar — null until the first load picks a random one. */
  avatar: PlayerAvatar | null;
  /**
   * True from picking an avatar on this device until Game Center has it. Only
   * a pending pick replaces the one on the avatar board, so an older save on
   * another device never undoes a newer pick.
   */
  avatarPending: boolean;
  /** Emoji packs bought with coins; the free pack is always included. */
  unlockedAvatarPacks: AvatarPackId[];
  /** Bought the Times of Day pack, which unlocks every sky but classic. */
  skyPackUnlocked: boolean;
  /** Toxic's backdrop. Classic unless the pack is owned. */
  equippedSky: SkyId;
  bestComboAllTime: number;
  /** Deepest level reached in a normal (non-daily) run */
  bestLevel: number;
  /** Best daily score for a calendar day (today when date matches) */
  dailyBest: { date: string; score: number; level: number };
  /** Best daily score ever, with the day it was set */
  dailyRecord: { date: string; score: number; level: number };
  soundMuted: boolean;
  /** Click when pressing a MainButton; Sound off silences it too */
  buttonSoundsEnabled: boolean;
  /** Vibration / haptic feedback during play */
  hapticsEnabled: boolean;
  /** Finished runs across all modes (normal + daily) */
  totalRuns: number;
  /** Soft “enjoying MeterZone?” — `accepted` stops auto prompts */
  reviewPromptStatus: ReviewPromptStatus;
  /**
   * Soft prompts already dismissed with Not now (0…REVIEW_PROMPT_MAX).
   * Caps lifetime auto-asks so we don't fatigue players.
   */
  reviewPromptsShown: number;
  /** totalRuns when the last soft prompt was answered (decline). */
  reviewLastPromptAtRuns: number;
  /**
   * Fills already coached with the on-screen TAP hint (0…TAP_HINT_PLAYS).
   * Advances after a hint is on screen so an unseen fill is not charged.
   * New installs start at 0; players from before this field skip the coach.
   */
  tapHintPlays: number;
  /** UTC day of the last daily finish paid out — never paid twice. */
  dailyRewardDay: string;
  /** Perfects across every finished run */
  totalPerfects: number;
  /** Consecutive UTC days with a finished daily, ending on `day`. */
  dailyStreak: { day: string; count: number };
  /** Achievements earned on this device, signed in or not. */
  earnedAchievements: AchievementId[];
  /** The earned ones Game Center has accepted. */
  reportedAchievements: AchievementId[];
};
