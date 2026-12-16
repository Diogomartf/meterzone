import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { Pressable, Text, View } from 'react-native';
import { msg, useGT, useMessages } from 'gt-react-native';

import { trackTap } from '@/analytics';
import { GameColors } from '@/constants/gameTheme';
import { formatScore } from '@/game/format';
import { MainButton } from '@/game/MainButton';
import { styles } from '@/game/menuSheetStyles';
import { CoinProgress } from '@/game/CoinProgress';
import { SKIES, SKY_PACK_COST, skyOwned, type SkyId } from '@/game/sky';

const COIN = require('../../assets/images/coin.webp');
const LOCK_ICON = { ios: 'lock.fill', android: 'lock', web: 'lock' } as const;

const SKY_NAME: Record<SkyId, string> = {
  classic: msg('Default'),
  sunrise: msg('Sunrise'),
  morning: msg('Morning'),
  noon: msg('Noon'),
  golden: msg('Golden hour'),
  sunset: msg('Sunset'),
  dusk: msg('Dusk'),
  night: msg('Night'),
};

/** Small sky art, for the picker tiles and the Toxic card's preview. */
export const SKY_THUMB: Record<SkyId, number> = {
  classic: require('../../assets/images/sky-thumb-classic.webp'),
  sunrise: require('../../assets/images/sky-thumb-sunrise.webp'),
  morning: require('../../assets/images/sky-thumb-morning.webp'),
  noon: require('../../assets/images/sky-thumb-noon.webp'),
  golden: require('../../assets/images/sky-thumb-golden.webp'),
  sunset: require('../../assets/images/sky-thumb-sunset.webp'),
  dusk: require('../../assets/images/sky-thumb-dusk.webp'),
  night: require('../../assets/images/sky-thumb-night.webp'),
};

type SkyPickerProps = {
  coins: number;
  packUnlocked: boolean;
  equippedSky: SkyId;
  onUnlockPack: () => void;
  onEquip: (id: SkyId) => void;
};

/**
 * Toxic's backdrops, inside its shop card: a tile per sky, and until the
 * Times of Day pack is bought, a coin pill that buys every one of them.
 */
export function SkyPicker({
  coins,
  packUnlocked,
  equippedSky,
  onUnlockPack,
  onEquip,
}: SkyPickerProps) {
  const gt = useGT();
  const m = useMessages();
  const affordable = coins >= SKY_PACK_COST;

  return (
    <View style={styles.skyPicker}>
      <View style={styles.skyPickerHeader}>
        <Text style={styles.skyPickerLabel}>{gt('TIME OF DAY')}</Text>
        <Text style={styles.skyPickerName} numberOfLines={1}>
          {m(SKY_NAME[equippedSky])}
        </Text>
      </View>
      <View style={styles.skyTiles}>
        {SKIES.map((sky) => {
          const owned = skyOwned(sky.id, packUnlocked);
          const active = sky.id === equippedSky;
          const name = m(SKY_NAME[sky.id]);
          return (
            <Pressable
              key={sky.id}
              onPress={() => {
                trackTap('skins.sky_tile', {
                  sky: sky.id,
                  action: active ? 'equipped' : owned ? 'equip' : 'locked',
                });
                if (owned && !active) onEquip(sky.id);
              }}
              disabled={!owned || active}
              style={({ pressed }) => [
                styles.skyTile,
                active && styles.skyTileActive,
                pressed && styles.tilePressed,
              ]}
              accessibilityRole="button"
              accessibilityState={{ disabled: !owned, selected: active }}
              accessibilityLabel={
                active
                  ? gt('{name} sky. Equipped.', { name })
                  : owned
                    ? gt('Equip {name} sky', { name })
                    : gt('{name} sky locked. Unlock Times of Day.', { name })
              }
            >
              <Image
                source={SKY_THUMB[sky.id]}
                style={[styles.skyTileArt, !owned && styles.skyTileLocked]}
                contentFit="cover"
                contentPosition="top"
              />
              {!owned ? (
                <View style={styles.skyTileLock}>
                  <SymbolView
                    name={LOCK_ICON}
                    size={11}
                    tintColor={GameColors.white}
                    weight="bold"
                  />
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      {!packUnlocked ? (
        affordable ? (
          <MainButton
            tone="gold"
            size="small"
            label={gt('Unlock all · {cost}', {
              cost: formatScore(SKY_PACK_COST),
            })}
            accessibilityLabel={gt('Unlock every sky for {cost} coins', {
              cost: SKY_PACK_COST,
            })}
            track="skins.sky_pack_unlock"
            onPress={onUnlockPack}
          />
        ) : (
          <View style={styles.skyPackShort}>
            <View style={styles.skinShort}>
              <Image
                source={COIN}
                style={styles.skyPackCoin}
                contentFit="contain"
              />
              <Text style={styles.skinShortText} numberOfLines={1}>
                {gt('All skies {cost} · {count} more coins', {
                  cost: formatScore(SKY_PACK_COST),
                  count: formatScore(SKY_PACK_COST - coins),
                })}
              </Text>
            </View>
            <CoinProgress coins={coins} cost={SKY_PACK_COST} />
          </View>
        )
      ) : null}
    </View>
  );
}
