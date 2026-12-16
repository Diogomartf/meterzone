import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { msg, useGT, useMessages } from 'gt-react-native';

import { trackTap } from '@/analytics';
import { GameColors, Gradients } from '@/constants/gameTheme';
import { formatScore } from '@/game/format';
import { CoinProgress } from '@/game/CoinProgress';
import { MainButton } from '@/game/MainButton';
import { styles } from '@/game/menuSheetStyles';
import {
  SKINS,
  SKIN_IDS,
  skinAction,
  type SkinAction,
  type SkinDef,
} from '@/game/skins';
import { SKY_THUMB, SkyPicker } from '@/game/SkyPicker';
import type { SkyId } from '@/game/sky';
import type { SkinId } from '@/game/types';
import { useSheetBottomPad } from '@/game/useSheetBottomPad';

const COIN = require('../../assets/images/coin.webp');

const SKIN_NAME: Record<SkinId, string> = {
  toxic: msg('Toxic'),
  lava: msg('Lava'),
  ice: msg('Ice'),
  gold: msg('Gold'),
};

/** Tag in each card's corner; rarer as the price climbs. */
const SKIN_RARITY: Record<SkinId, { label: string; color: string }> = {
  toxic: { label: msg('COMMON'), color: '#8A98B4' },
  lava: { label: msg('RARE'), color: '#3B8EEA' },
  ice: { label: msg('EPIC'), color: '#9B5CF0' },
  gold: { label: msg('LEGENDARY'), color: '#F0A21A' },
};

const SKIN_BLURB: Record<SkinId, string> = {
  toxic: msg('The classic'),
  lava: msg('Molten and loud'),
  ice: msg('Cool and precise'),
  gold: msg('Champion shine'),
};

/** Capsule art per skin. Toxic has none yet, so it's drawn from its colours. */
const SKIN_ART: Partial<Record<SkinId, number>> = {
  lava: require('../../assets/images/skin-lava.webp'),
  ice: require('../../assets/images/skin-ice.webp'),
  gold: require('../../assets/images/skin-gold.webp'),
};

/** Each card's wash, a pale take on the skin's own colour. */
const SKIN_TINT: Record<SkinId, string> = {
  toxic: '#E3F8EC',
  lava: '#FFE8E0',
  ice: '#E2F0FC',
  gold: '#FFF2DA',
};

const CHECK_ICON = {
  ios: 'checkmark',
  android: 'check',
  web: 'check',
} as const;
const LOCK_ICON = { ios: 'lock.fill', android: 'lock', web: 'lock' } as const;

type SkinShopProps = {
  coins: number;
  unlockedSkins: readonly SkinId[];
  equippedSkin: SkinId;
  onUnlock: (id: SkinId) => void;
  onEquip: (id: SkinId) => void;
  skyPackUnlocked: boolean;
  equippedSky: SkyId;
  onUnlockSkyPack: () => void;
  onEquipSky: (id: SkyId) => void;
};

function PriceTag({ cost }: { cost: number }) {
  const gt = useGT();
  return (
    <LinearGradient
      colors={Gradients.coinGold}
      style={styles.skinPrice}
      accessibilityLabel={gt('{cost} coins', { cost })}
    >
      <Image source={COIN} style={styles.skinPriceCoin} contentFit="contain" />
      <Text style={styles.skinPriceText}>{formatScore(cost)}</Text>
    </LinearGradient>
  );
}

/** Stand-in capsule for a skin without art: its liquid in an ink-rimmed pill. */
function DrawnCapsule({ skin }: { skin: SkinDef }) {
  return (
    <View style={styles.skinCapsule}>
      <LinearGradient
        // Skip the foam colour so it reads as liquid top to bottom.
        colors={[
          skin.liquid[1],
          skin.liquid[2],
          skin.liquid[3],
          skin.liquid[4],
        ]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={styles.skinCapsuleLiquid}
      />
      <View style={styles.skinCapsuleShine} />
      <View style={styles.skinCapsuleRing} />
    </View>
  );
}

function SkinCard({
  skin,
  action,
  coins,
  onUnlock,
  onEquip,
  children,
  artBackdrop,
}: {
  skin: SkinDef;
  action: SkinAction;
  coins: number;
  onUnlock: (id: SkinId) => void;
  onEquip: (id: SkinId) => void;
  /** Extra controls under the art, like Toxic's skies. */
  children?: ReactNode;
  /** Scene behind the capsule, like Toxic's chosen sky. */
  artBackdrop?: number;
}) {
  const gt = useGT();
  const m = useMessages();
  const lockedShort = Math.max(0, skin.cost - coins);
  const name = m(SKIN_NAME[skin.id]);
  const pressable = action === 'equip' || action === 'unlock';
  const art = SKIN_ART[skin.id];
  const rarity = SKIN_RARITY[skin.id];

  const label =
    action === 'equipped'
      ? gt('{name} skin. Equipped.', { name })
      : action === 'equip'
        ? gt('Equip {name} skin', { name })
        : action === 'unlock'
          ? gt('Unlock {name} for {cost} coins', {
              name,
              cost: skin.cost,
            })
          : gt('{name} skin locked. {cost} coins. Need {count} more coins.', {
              name,
              cost: skin.cost,
              count: lockedShort,
            });

  const onPress = () => {
    if (action === 'equip') onEquip(skin.id);
    if (action === 'unlock') onUnlock(skin.id);
  };

  const top = (
    <>
      <View style={styles.skinHeader}>
        <Text style={styles.skinName} numberOfLines={1}>
          {name}
        </Text>
        <View style={[styles.skinRarity, { backgroundColor: rarity.color }]}>
          <Text style={styles.skinRarityText}>{m(rarity.label)}</Text>
        </View>
      </View>
      <Text style={styles.skinBlurb} numberOfLines={1}>
        {m(SKIN_BLURB[skin.id])}
      </Text>
      <View
        style={[styles.skinArtWrap, artBackdrop != null && styles.skinStage]}
      >
        {artBackdrop != null ? (
          <Image
            source={artBackdrop}
            style={styles.skinStageArt}
            contentFit="cover"
            contentPosition="bottom"
            transition={250}
          />
        ) : null}
        {art != null ? (
          <Image source={art} style={styles.skinArt} contentFit="contain" />
        ) : (
          <DrawnCapsule skin={skin} />
        )}
      </View>
    </>
  );
  const bottom = (
    <View style={styles.skinCardBottom}>
      {action === 'equipped' ? (
        <View style={[styles.skinBadge, styles.skinBadgeEquipped]}>
          <SymbolView
            name={CHECK_ICON}
            size={15}
            tintColor={GameColors.white}
            weight="heavy"
          />
          <Text style={[styles.skinBadgeText, styles.skinBadgeTextEquipped]}>
            {gt('Equipped')}
          </Text>
        </View>
      ) : action === 'equip' ? (
        <View style={[styles.skinBadge, styles.skinBadgeEquip]}>
          <Text style={styles.skinBadgeText}>{gt('Equip')}</Text>
        </View>
      ) : (
        <>
          <PriceTag cost={skin.cost} />
          {action === 'unlock' ? (
            <MainButton
              tone="gold"
              size="small"
              label={gt('Unlock')}
              track="skins.unlock"
              trackProps={{ skin: skin.id }}
              onPress={onPress}
            />
          ) : (
            <>
              <View style={styles.skinShort}>
                <SymbolView
                  name={LOCK_ICON}
                  size={13}
                  tintColor="#6B7A99"
                  weight="bold"
                />
                <Text style={styles.skinShortText} numberOfLines={1}>
                  {gt('{count} more coins', {
                    count: formatScore(lockedShort),
                  })}
                </Text>
              </View>
              <CoinProgress coins={coins} cost={skin.cost} />
            </>
          )}
        </>
      )}
    </View>
  );

  if (children == null) {
    return (
      <Pressable
        onPress={() => {
          trackTap('skins.card', { skin: skin.id, action });
          onPress();
        }}
        disabled={!pressable}
        style={({ pressed }) => [
          styles.skinCard,
          { backgroundColor: SKIN_TINT[skin.id] },
          action === 'equipped' && styles.skinCardEquipped,
          pressed && pressable && styles.tilePressed,
        ]}
        accessibilityRole="button"
        accessibilityState={{
          disabled: !pressable,
          selected: action === 'equipped',
        }}
        accessibilityLabel={label}
      >
        <View style={styles.skinCardTop}>{top}</View>
        {bottom}
      </Pressable>
    );
  }

  // With controls of its own inside (Toxic's skies), the card can't be one
  // accessible button: that would hide them from VoiceOver. The header and
  // art take the card's tap and label instead.
  return (
    <View
      style={[
        styles.skinCard,
        { backgroundColor: SKIN_TINT[skin.id] },
        action === 'equipped' && styles.skinCardEquipped,
      ]}
    >
      <Pressable
        onPress={() => {
          trackTap('skins.card', { skin: skin.id, action });
          onPress();
        }}
        disabled={!pressable}
        style={({ pressed }) => [
          styles.skinCardTop,
          pressed && pressable && styles.tilePressed,
        ]}
        accessibilityRole="button"
        accessibilityState={{
          disabled: !pressable,
          selected: action === 'equipped',
        }}
        accessibilityLabel={label}
      >
        {top}
      </Pressable>
      {children}
      <Pressable
        onPress={() => {
          trackTap('skins.card', { skin: skin.id, action });
          onPress();
        }}
        disabled={!pressable}
        accessible={false}
      >
        {bottom}
      </Pressable>
    </View>
  );
}

export function CoinBank({ coins }: { coins: number }) {
  const gt = useGT();
  return (
    <LinearGradient colors={Gradients.coinGold} style={styles.skinBank}>
      <Text style={styles.skinBankLabel}>{gt('YOUR COINS')}</Text>
      <View style={styles.skinBankValueRow}>
        <Image source={COIN} style={styles.skinBankCoin} contentFit="contain" />
        <Text
          style={styles.skinBankValue}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
        >
          {formatScore(coins)}
        </Text>
      </View>
    </LinearGradient>
  );
}

/** Menu shop — spend run coins on meter looks that are already in save data. */
export function SkinShop({
  coins,
  unlockedSkins,
  equippedSkin,
  onUnlock,
  onEquip,
  skyPackUnlocked,
  equippedSky,
  onUnlockSkyPack,
  onEquipSky,
}: SkinShopProps) {
  const bottomPad = useSheetBottomPad();

  return (
    <ScrollView
      style={styles.menuScroll}
      contentContainerStyle={[styles.menuScrollContent, bottomPad]}
      showsVerticalScrollIndicator={false}
      bounces={false}
      nestedScrollEnabled
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.skinGrid}>
        {SKIN_IDS.map((id) => {
          const skin = SKINS[id];
          return (
            <SkinCard
              key={id}
              skin={skin}
              action={skinAction(skin, equippedSkin, unlockedSkins, coins)}
              coins={coins}
              onUnlock={onUnlock}
              onEquip={onEquip}
              artBackdrop={id === 'toxic' ? SKY_THUMB[equippedSky] : undefined}
            >
              {id === 'toxic' ? (
                <SkyPicker
                  coins={coins}
                  packUnlocked={skyPackUnlocked}
                  equippedSky={equippedSky}
                  onUnlockPack={onUnlockSkyPack}
                  onEquip={onEquipSky}
                />
              ) : null}
            </SkinCard>
          );
        })}
      </View>
    </ScrollView>
  );
}
