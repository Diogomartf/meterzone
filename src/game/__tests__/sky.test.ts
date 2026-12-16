import { describe, expect, test } from 'bun:test';

import { AVATAR_PACKS } from '../avatars';
import { SKINS } from '../skins';
import {
  DEFAULT_SKY,
  SKIES,
  SKY_PACK_COST,
  isDarkSky,
  isSkyId,
  skyOwned,
} from '../sky';

describe('skies', () => {
  test('classic is free, the rest need the pack', () => {
    expect(skyOwned(DEFAULT_SKY, false)).toBe(true);
    for (const sky of SKIES.filter((s) => s.id !== DEFAULT_SKY)) {
      expect(skyOwned(sky.id, false)).toBe(false);
      expect(skyOwned(sky.id, true)).toBe(true);
    }
  });

  test('the pack stays cheaper than any skin or paid avatar pack', () => {
    const paid = [
      ...Object.values(SKINS).map((s) => s.cost),
      ...AVATAR_PACKS.map((p) => p.cost),
    ].filter((cost) => cost > 0);
    expect(SKY_PACK_COST).toBeLessThan(Math.min(...paid));
  });

  test('only dusk and night are dark', () => {
    expect(SKIES.filter((s) => isDarkSky(s.id)).map((s) => s.id)).toEqual([
      'dusk',
      'night',
    ]);
  });

  test('recognises sky ids', () => {
    expect(isSkyId('night')).toBe(true);
    expect(isSkyId('lava')).toBe(false);
    expect(isSkyId(undefined)).toBe(false);
  });
});
