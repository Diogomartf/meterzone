/**
 * Backdrops for the Toxic skin. Classic is free; the Times of Day pack unlocks
 * the rest in one purchase, then the player equips one. The sky never changes
 * during a run.
 */
export type SkyId =
  | 'classic'
  | 'sunrise'
  | 'morning'
  | 'noon'
  | 'golden'
  | 'sunset'
  | 'dusk'
  | 'night';

export type SkyDef = {
  id: SkyId;
  /** Dark skies need light text and a light status bar. */
  dark: boolean;
};

/** Shop order: free classic first, then the pack from dawn to night. */
export const SKIES: readonly SkyDef[] = [
  { id: 'classic', dark: false },
  { id: 'sunrise', dark: false },
  { id: 'morning', dark: false },
  { id: 'noon', dark: false },
  { id: 'golden', dark: false },
  { id: 'sunset', dark: false },
  { id: 'dusk', dark: true },
  { id: 'night', dark: true },
];

export const DEFAULT_SKY: SkyId = 'classic';

/**
 * The whole Times of Day pack. Kept cheap on purpose: about 10 average games
 * (~53 coins each), a small first thing to buy well before Lava.
 */
export const SKY_PACK_COST = 500;

export function isSkyId(value: unknown): value is SkyId {
  return SKIES.some((sky) => sky.id === value);
}

export function isDarkSky(id: SkyId): boolean {
  return SKIES.find((sky) => sky.id === id)?.dark ?? false;
}

/** Whether the player may equip this sky. */
export function skyOwned(id: SkyId, packUnlocked: boolean): boolean {
  return id === DEFAULT_SKY || packUnlocked;
}
