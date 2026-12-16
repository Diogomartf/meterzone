import Constants from 'expo-constants';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { startTransition, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
  type ViewInstance,
} from 'react-native';
import {
  GestureDetector,
  GestureHandlerRootView,
  usePanGesture,
} from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useGT, useLocaleSelector, useMessages } from 'gt-react-native';

import { trackScreen, trackTap } from '@/analytics';
import { GameColors, Gradients } from '@/constants/gameTheme';
import {
  ActionRow,
  MenuTile,
  RecordCard,
  TodayStrip,
  ModeRow,
  SupportCard,
  TabSwitch,
  ToggleRow,
  type HighscoreKind,
} from '@/game/menuRows';
import { AvatarPicker } from '@/game/AvatarPicker';
import { FlatButton } from '@/game/FlatButton';
import { HowToPlay } from '@/game/HowToPlay';
import { PlayModeSheet } from '@/game/PlayModeSheet';
import { styles } from '@/game/menuSheetStyles';
import { rankingAvailable } from '@/game/ranking';
import { MARKETING_URL } from '@/game/review';
import { RankingScreen } from '@/game/RankingScreen';
import { CoinBank, SkinShop } from '@/game/SkinShop';
import type { SkyId } from '@/game/sky';
import { captureAndShare, shareScoreCaption } from '@/game/share';
import { formatScore } from '@/game/format';
import type { AvatarPackId, PlayerAvatar, SkinId } from '@/game/types';
import { useSheetBottomPad } from '@/game/useSheetBottomPad';
import gtConfig from '../../gt.config.json';

const LOGO = require('../../assets/images/zone-meter-logo.webp');
const COIN = require('../../assets/images/coin.webp');
const CROWN = require('../../assets/images/hof-crown.webp');
const PLAY_MODE_ART = require('../../assets/images/menu-play-mode.webp');
const CROWN_ART = require('../../assets/images/crown.webp');
const RANKING_ART = require('../../assets/images/menu-ranking.webp');
const SKINS_ART = require('../../assets/images/menu-skins.webp');

/** Top-to-bottom washes for the menu root's tiles. */
const TILE_TINTS = {
  blue: ['#DDF0FF', '#C6E5FC'],
  gold: ['#FFF5D6', '#FFE9AE'],
  lavender: ['#ECEBFF', '#DCDCFB'],
  mint: ['#DDF8F0', '#C3F0E3'],
} as const;
const MEDAL = require('../../assets/images/hof-medal.webp');

const BACK_ICON = {
  ios: 'chevron.left',
  android: 'chevron_left',
  web: 'chevron_left',
} as const;
const CLOSE_ICON = { ios: 'xmark', android: 'close', web: 'close' } as const;
const HOME_ICON = { ios: 'house', android: 'home', web: 'home' } as const;
const RESTART_ICON = {
  ios: 'arrow.clockwise',
  android: 'refresh',
  web: 'refresh',
} as const;
const SETTINGS_ICON = {
  ios: 'gearshape',
  android: 'settings',
  web: 'settings',
} as const;
const HELP_ICON = {
  ios: 'questionmark.circle',
  android: 'help',
  web: 'help',
} as const;
const SOUND_ICON = {
  ios: 'speaker.wave.2',
  android: 'volume_up',
  web: 'volume_up',
} as const;
const TAP_ICON = {
  ios: 'hand.tap',
  android: 'touch_app',
  web: 'touch_app',
} as const;
const HAPTICS_ICON = {
  ios: 'iphone.radiowaves.left.and.right',
  android: 'vibration',
  web: 'vibration',
} as const;
const GLOBE_ICON = {
  ios: 'globe',
  android: 'language',
  web: 'language',
} as const;
const PRIVACY_ICON = {
  ios: 'checkmark.shield',
  android: 'verified_user',
  web: 'verified_user',
} as const;
const DELETE_ICON = { ios: 'trash', android: 'delete', web: 'delete' } as const;
const PRIVACY_URL = `${MARKETING_URL}privacy/`;
const AUTHOR_URL = 'https://diogo.xyz';
const FEEDBACK_ICON = {
  ios: 'envelope',
  android: 'mail',
  web: 'mail',
} as const;

/**
 * Display order for the picker. `useLocaleSelector` otherwise sorts locales
 * alphabetically by native name, which buries Portugal under Brasil; passing an
 * explicit list keeps gt.config.json the one place that order is decided.
 */
const LOCALE_ORDER = [gtConfig.defaultLocale, ...gtConfig.locales];

type MenuView =
  | 'menu'
  | 'highscores'
  | 'ranking'
  | 'howto'
  | 'settings'
  | 'language'
  | 'skins';

type MenuSheetProps = {
  visible: boolean;
  soundOn: boolean;
  buttonSoundsOn: boolean;
  hapticsOn: boolean;
  /** Show go-back when a run is in progress or finished */
  canGoBack: boolean;
  dailyMode: boolean;
  /** View to show when the sheet opens (defaults to the menu root). */
  initialView?: MenuView;
  highScore: number;
  bestLevel: number;
  /** A daily run finished today, even one that scored zero. */
  dailyPlayedToday: boolean;
  dailyTodayScore: number;
  dailyTodayLevel: number;
  dailyRecordScore: number;
  dailyRecordLevel: number;
  dailyRecordDate: string;
  coins: number;
  unlockedSkins: readonly SkinId[];
  equippedSkin: SkinId;
  avatar: PlayerAvatar | null;
  unlockedAvatarPacks: readonly AvatarPackId[];
  skyPackUnlocked: boolean;
  equippedSky: SkyId;
  onClose: () => void;
  onToggleSound: () => void;
  onToggleButtonSounds: () => void;
  onToggleHaptics: () => void;
  onGoBack: () => void;
  /** Starts the current mode over; shown only mid-run. */
  onRestart: () => void;
  onStartMode: (daily: boolean) => void;
  onSendFeedback: () => void;
  onDeleteData: () => void;
  onUnlockSkin: (id: SkinId) => void;
  onEquipSkin: (id: SkinId) => void;
  onSelectAvatar: (avatar: PlayerAvatar) => void;
  onUnlockAvatarPack: (id: AvatarPackId) => void;
  onUnlockSkyPack: () => void;
  onEquipSky: (id: SkyId) => void;
};

export function MenuSheet({
  visible,
  soundOn,
  buttonSoundsOn,
  hapticsOn,
  canGoBack,
  dailyMode,
  initialView = 'menu',
  highScore,
  bestLevel,
  dailyPlayedToday,
  dailyTodayScore,
  dailyTodayLevel,
  dailyRecordScore,
  dailyRecordLevel,
  dailyRecordDate,
  coins,
  unlockedSkins,
  equippedSkin,
  avatar,
  unlockedAvatarPacks,
  skyPackUnlocked,
  equippedSky,
  onClose,
  onToggleSound,
  onToggleButtonSounds,
  onToggleHaptics,
  onGoBack,
  onRestart,
  onStartMode,
  onSendFeedback,
  onDeleteData,
  onUnlockSkin,
  onEquipSkin,
  onSelectAvatar,
  onUnlockAvatarPack,
  onUnlockSkyPack,
  onEquipSky,
}: MenuSheetProps) {
  const gt = useGT();
  const m = useMessages();
  const {
    locale,
    locales: availableLocales,
    setLocale,
    getLocaleProperties,
  } = useLocaleSelector(LOCALE_ORDER);
  const bottomPad = useSheetBottomPad();
  const { height: windowH } = useWindowDimensions();
  const sheetH = Math.round(windowH * 0.92);
  const translateY = useSharedValue(sheetH);
  const overlayOpacity = useSharedValue(0);
  const bodyX = useSharedValue(0);
  const [view, setView] = useState<MenuView>('menu');
  const [shopTab, setShopTab] = useState<'skins' | 'avatar'>('skins');
  const [modeSheetOpen, setModeSheetOpen] = useState(false);

  const [sharingKind, setSharingKind] = useState<HighscoreKind | null>(null);
  const normalShareRef = useRef<ViewInstance>(null);
  const dailyShareRef = useRef<ViewInstance>(null);
  const sharingDaily = sharingKind === 'record';
  const version =
    Constants.expoConfig?.version ?? Constants.nativeAppVersion ?? '1.0.0';

  // Reset to the requested view when the sheet opens. Done during render rather than
  // in an effect so the first painted frame already shows the right view.
  // https://react.dev/learn/you-might-not-need-an-effect
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setView(initialView);
    else setModeSheetOpen(false);
  }

  useEffect(() => {
    if (visible) {
      // Park off-screen + invisible before springing in so Modal mount can't flash.
      translateY.set(sheetH);
      overlayOpacity.set(0);
      overlayOpacity.set(withTiming(1, { duration: 180 }));
      translateY.set(withSpring(0, { damping: 22, stiffness: 220, mass: 0.9 }));
    } else {
      translateY.set(sheetH);
      overlayOpacity.set(0);
    }
  }, [visible, sheetH, translateY, overlayOpacity]);

  const dismiss = () => {
    overlayOpacity.set(withTiming(0, { duration: 180 }));
    translateY.set(
      withTiming(sheetH, { duration: 220 }, (finished) => {
        if (finished) runOnJS(onClose)();
      }),
    );
  };

  const confirmDeleteData = () => {
    Alert.alert(
      gt('Delete all data?'),
      gt(
        'This clears high score, best level, coins, and unlocks. This cannot be undone.',
      ),
      [
        { text: gt('Cancel'), style: 'cancel' },
        {
          text: gt('Delete'),
          style: 'destructive',
          onPress: onDeleteData,
        },
      ],
    );
  };

  const overlayStyle = useAnimatedStyle(() => ({
    opacity: overlayOpacity.value,
  }));

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  const bodyStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: bodyX.value }],
  }));

  // `Modal` renders nothing while closed, but everything below — 60-odd
  // translation lookups, the locale list, a fresh Pan gesture, the element tree
  // for all seven views — is built by *this* render first. The sheet is shut
  // for almost every GameScreen render, so stop before paying for it. Every
  // hook above still runs, so the open/close animation is untouched.
  useEffect(() => {
    if (visible) trackScreen(`menu/${view}`);
  }, [view, visible]);

  // Gesture hooks sit above the early return so every render calls them.
  // Handle + header only. Wrapping the whole sheet in a Pan gesture steals
  // vertical movement from ScrollView on a lot of Android devices.
  const pan = usePanGesture({
    activeOffsetY: 12,
    onUpdate: (e) => {
      translateY.set(Math.max(0, e.translationY));
      overlayOpacity.set(Math.max(0, 1 - e.translationY / sheetH));
    },
    onDeactivate: (e) => {
      const shouldClose = e.translationY > 110 || e.velocityY > 900;
      if (shouldClose) {
        overlayOpacity.set(withTiming(0, { duration: 160 }));
        translateY.set(
          withTiming(sheetH, { duration: 200 }, (finished) => {
            if (finished) runOnJS(onClose)();
          }),
        );
      } else {
        overlayOpacity.set(withTiming(1, { duration: 160 }));
        translateY.set(withSpring(0, { damping: 22, stiffness: 240 }));
      }
    },
  });

  const goToMenu = () => {
    setView('menu');
    bodyX.set(0);
  };

  // Swipe right on a nested view to go back, like a navigation stack. Only
  // horizontal drags activate it; vertical ones fail it so lists still scroll.
  const swipeBack = usePanGesture({
    enabled: view !== 'menu',
    activeOffsetX: 16,
    failOffsetY: [-12, 12],
    onUpdate: (e) => {
      bodyX.set(Math.max(0, e.translationX * 0.6));
    },
    onDeactivate: (e) => {
      if (e.translationX > 90 || e.velocityX > 700) {
        runOnJS(goToMenu)();
      } else {
        bodyX.set(withSpring(0, { damping: 22, stiffness: 260 }));
      }
    },
  });

  if (!visible) return null;

  const title =
    view === 'menu'
      ? gt('MENU')
      : view === 'highscores'
        ? gt('HALL OF FAME')
        : view === 'ranking'
          ? gt('RANKING')
          : view === 'howto'
            ? gt('HOW TO PLAY')
            : view === 'language'
              ? gt('LANGUAGE')
              : view === 'skins'
                ? gt('AVATAR & SKINS')
                : gt('SETTINGS');

  const formatDay = (iso: string) =>
    new Date(iso + 'T12:00:00').toLocaleDateString(locale, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });

  const recordMeta =
    dailyRecordDate.length > 0 ? formatDay(dailyRecordDate) : undefined;

  /**
   * Each language named in its own tongue. Both Portuguese entries read
   * "Português" — the flag and the region subtitle are what tell them apart,
   * the way the platform's own language settings present them.
   */
  const nativeName = (code: string) => {
    const { nativeLanguageName } = getLocaleProperties(code);
    const name = nativeLanguageName || code;
    // Portuguese and Spanish lowercase their language names; a list of options
    // reads better capitalized, the way the platform's own settings show them.
    return name.charAt(0).toUpperCase() + name.slice(1);
  };

  /** Flag of the region the locale resolves to — en → 🇺🇸, pt → 🇧🇷, pt-PT → 🇵🇹. */
  const flagged = (code: string) =>
    `${getLocaleProperties(code).emoji}  ${nativeName(code)}`;

  const currentLanguageName = flagged(locale);

  /**
   * GTProvider loads the new locale's file behind a Suspense boundary. Without
   * a transition React swaps in that boundary's fallback, blanking the app to
   * the root background and re-revealing the first screen; inside one, the
   * current screen stays put until the translations are ready.
   */
  const switchLocale = (code: string) => {
    if (code === locale) return;
    startTransition(() => setLocale(code));
  };

  const shareHighscore = async (kind: HighscoreKind) => {
    if (sharingKind) return;
    const target =
      kind === 'normal' ? normalShareRef.current : dailyShareRef.current;

    // Re-renders the card with its logo and without the share button, so the
    // capture below picks up the shareable framing.
    setSharingKind(kind);
    // `finally` would read better, but React Compiler cannot lower a try block
    // with a finalizer and would skip optimizing this whole file.
    await captureAndShare(target, { message: shareScoreCaption(m) }).catch(
      () => {
        Alert.alert(
          gt('Share failed'),
          gt('Could not create the share image.'),
        );
      },
    );
    setSharingKind(null);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={
        modeSheetOpen
          ? () => setModeSheetOpen(false)
          : view === 'menu'
            ? dismiss
            : () => setView('menu')
      }
      statusBarTranslucent
    >
      <GestureHandlerRootView style={styles.overlayRoot}>
        {/* Only the dim layer fades on drag — the sheet stays opaque. */}
        <Animated.View
          style={[styles.backdrop, styles.overlayHidden, overlayStyle]}
        >
          <Pressable
            style={styles.dismissArea}
            onPress={() => {
              trackTap('menu.backdrop');
              dismiss();
            }}
            accessibilityLabel={gt('Dismiss menu')}
          />
        </Animated.View>
        <View style={styles.sheetContainer} pointerEvents="box-none">
          <Animated.View
            collapsable={false}
            style={[styles.sheet, { height: sheetH }, sheetStyle]}
          >
            <GestureDetector gesture={pan}>
              <View collapsable={false}>
                <View style={styles.handleHit}>
                  <View style={styles.handle} />
                </View>

                <View style={styles.header}>
                  {view !== 'menu' ? (
                    <FlatButton
                      tone="soft"
                      track={`${view}.back`}
                      onPress={() => setView('menu')}
                      icon={BACK_ICON}
                      hitSlop={10}
                      accessibilityLabel={gt('Back')}
                    />
                  ) : null}
                  <Text
                    style={[styles.title, view === 'menu' && styles.titleRoot]}
                  >
                    {title}
                  </Text>
                  {/* Mid-run the header holds restart and home; coins can wait. */}
                  {view === 'menu' && !canGoBack ? (
                    <View style={styles.coinPillSlot} pointerEvents="box-none">
                      <Pressable
                        onPress={() => {
                          trackTap('menu.coins');
                          setView('skins');
                        }}
                        style={({ pressed }) =>
                          pressed ? styles.closeBtnPressed : undefined
                        }
                        hitSlop={6}
                        accessibilityRole="button"
                        accessibilityLabel={gt('{count} coins', {
                          count: formatScore(coins),
                        })}
                      >
                        <LinearGradient
                          colors={Gradients.coinGold}
                          style={styles.coinPill}
                        >
                          <Image
                            source={COIN}
                            style={styles.coinPillIcon}
                            contentFit="contain"
                          />
                          <Text style={styles.coinPillText}>
                            {formatScore(coins)}
                          </Text>
                        </LinearGradient>
                      </Pressable>
                    </View>
                  ) : null}
                  {view === 'menu' ? (
                    <View style={styles.headerActions}>
                      {canGoBack ? (
                        <FlatButton
                          tone="softTint"
                          track="menu.restart"
                          trackProps={{ mode: dailyMode ? 'daily' : 'normal' }}
                          onPress={onRestart}
                          icon={RESTART_ICON}
                          hitSlop={6}
                          accessibilityLabel={gt('Restart')}
                        />
                      ) : null}
                      {canGoBack ? (
                        <FlatButton
                          tone="soft"
                          track="menu.home"
                          onPress={onGoBack}
                          icon={HOME_ICON}
                          hitSlop={6}
                          accessibilityLabel={gt('Go home')}
                        />
                      ) : null}
                      <FlatButton
                        tone="soft"
                        track="menu.close"
                        onPress={dismiss}
                        icon={CLOSE_ICON}
                        hitSlop={6}
                        accessibilityLabel={gt('Close')}
                      />
                    </View>
                  ) : null}
                </View>
              </View>
            </GestureDetector>

            <GestureDetector gesture={swipeBack}>
              <Animated.View style={[styles.body, bodyStyle]}>
                {view === 'menu' ? (
                  <ScrollView
                    style={styles.menuScroll}
                    contentContainerStyle={[
                      styles.menuScrollContent,
                      bottomPad,
                    ]}
                    showsVerticalScrollIndicator={false}
                    bounces={false}
                    nestedScrollEnabled
                    keyboardShouldPersistTaps="handled"
                  >
                    <View style={styles.tiles}>
                      <MenuTile
                        label={gt('Play mode')}
                        subtitle={
                          dailyMode ? gt('Daily challenge') : gt('Normal run')
                        }
                        art={PLAY_MODE_ART}
                        artStyle={styles.tileArtPlayMode}
                        tint={TILE_TINTS.blue}
                        track="menu.play_mode"
                        onPress={() => setModeSheetOpen(true)}
                      />
                      <MenuTile
                        label={gt('Hall of fame')}
                        subtitle={gt('Your personal records')}
                        art={CROWN_ART}
                        artStyle={styles.tileArtCrown}
                        tint={TILE_TINTS.gold}
                        track="menu.hall_of_fame"
                        onPress={() => setView('highscores')}
                      />
                      {rankingAvailable ? (
                        <MenuTile
                          label={gt('Ranking')}
                          subtitle={gt('Compete worldwide')}
                          art={RANKING_ART}
                          artStyle={styles.tileArtRanking}
                          tint={TILE_TINTS.lavender}
                          track="menu.ranking"
                          onPress={() => setView('ranking')}
                        />
                      ) : null}
                      <MenuTile
                        label={gt('Avatar & skins')}
                        subtitle={gt('Make it yours')}
                        art={SKINS_ART}
                        artStyle={styles.tileArtSkins}
                        tint={TILE_TINTS.mint}
                        track="menu.skins"
                        onPress={() => setView('skins')}
                      />
                    </View>

                    <View style={styles.linkCard}>
                      <ActionRow
                        icon={SETTINGS_ICON}
                        label={gt('Settings')}
                        track="menu.settings"
                        onPress={() => setView('settings')}
                      />
                      <View style={styles.divider} />
                      <ActionRow
                        icon={HELP_ICON}
                        label={gt('How to play')}
                        track="menu.how_to_play"
                        onPress={() => setView('howto')}
                      />
                      <View style={styles.divider} />
                      <ActionRow
                        icon={FEEDBACK_ICON}
                        label={gt('Send feedback')}
                        track="menu.send_feedback"
                        onPress={onSendFeedback}
                      />
                    </View>

                    <SupportCard />

                    <Text style={styles.version}>MeterZone · v{version}</Text>
                    <Text style={styles.madeBy}>
                      {gt('Made by')}{' '}
                      <Text
                        style={styles.madeByLink}
                        onPress={() => {
                          trackTap('menu.author');
                          void Linking.openURL(AUTHOR_URL);
                        }}
                        accessibilityRole="link"
                      >
                        Diogo
                      </Text>
                    </Text>
                  </ScrollView>
                ) : null}

                {view === 'ranking' ? (
                  <RankingScreen
                    myAvatar={avatar}
                    highScore={highScore}
                    dailyTodayScore={dailyTodayScore}
                    onPlay={(kind) => onStartMode(kind === 'daily')}
                  />
                ) : null}

                {view === 'highscores' ? (
                  <ScrollView
                    style={styles.hsScroll}
                    contentContainerStyle={[styles.hsList, bottomPad]}
                    showsVerticalScrollIndicator={false}
                    nestedScrollEnabled
                    keyboardShouldPersistTaps="handled"
                  >
                    <Text style={styles.hsIntro}>
                      {gt(
                        "Your personal records — the best you've ever scored in each mode.",
                      )}
                    </Text>
                    <View
                      ref={normalShareRef}
                      collapsable={false}
                      style={[
                        styles.hsCapture,
                        sharingKind === 'normal' && styles.hsCaptureShot,
                      ]}
                    >
                      {sharingKind === 'normal' ? (
                        <Image
                          source={LOGO}
                          style={styles.hsLogo}
                          contentFit="contain"
                        />
                      ) : null}
                      <RecordCard
                        title={gt('Normal')}
                        art={CROWN}
                        sunburst
                        accent={GameColors.xpGold}
                        accentDeep="#E07B00"
                        score={highScore}
                        level={bestLevel}
                        emptyHint={gt('Beat the meter. Own the board.')}
                        hideShare={sharingKind === 'normal'}
                        shareTrack="highscores.share_normal"
                        onShare={() => void shareHighscore('normal')}
                      />
                    </View>
                    <View
                      ref={dailyShareRef}
                      collapsable={false}
                      style={[
                        styles.hsCapture,
                        sharingDaily && styles.hsCaptureShot,
                      ]}
                    >
                      {sharingDaily ? (
                        <Image
                          source={LOGO}
                          style={styles.hsLogo}
                          contentFit="contain"
                        />
                      ) : null}
                      <RecordCard
                        title={gt('Daily challenge')}
                        art={MEDAL}
                        accent={GameColors.playBlue}
                        accentDeep={GameColors.playBlueDark}
                        score={dailyRecordScore}
                        level={dailyRecordLevel}
                        meta={recordMeta}
                        emptyHint={gt('Same challenge for everyone. Go!')}
                        hideShare={sharingKind === 'record'}
                        shareTrack="highscores.share_daily"
                        onShare={() => void shareHighscore('record')}
                      >
                        {dailyRecordScore > 0 && sharingKind !== 'record' ? (
                          <TodayStrip
                            played={dailyPlayedToday}
                            score={dailyTodayScore}
                            level={dailyTodayLevel}
                            emptyHint={gt('Not played yet')}
                          />
                        ) : null}
                      </RecordCard>
                    </View>
                  </ScrollView>
                ) : null}

                {view === 'howto' ? (
                  <HowToPlay
                    contentStyle={bottomPad}
                    onPlay={() => onStartMode(dailyMode)}
                  />
                ) : null}

                {view === 'language' ? (
                  <ScrollView
                    style={styles.menuScroll}
                    contentContainerStyle={[
                      styles.menuScrollContent,
                      bottomPad,
                    ]}
                    showsVerticalScrollIndicator={false}
                    bounces={false}
                    nestedScrollEnabled
                    keyboardShouldPersistTaps="handled"
                  >
                    <View style={styles.card}>
                      {availableLocales.map((code, i) => (
                        <View key={code}>
                          {i > 0 ? <View style={styles.divider} /> : null}
                          <ModeRow
                            label={flagged(code)}
                            subtitle={
                              getLocaleProperties(code).nativeRegionName
                            }
                            selected={code === locale}
                            onPress={() => {
                              trackTap('language.select', {
                                from: locale,
                                to: code,
                              });
                              switchLocale(code);
                            }}
                          />
                        </View>
                      ))}
                    </View>
                  </ScrollView>
                ) : null}

                {view === 'skins' ? (
                  <View style={styles.shopBody}>
                    <CoinBank coins={coins} />
                    <TabSwitch
                      style={styles.shopTabs}
                      value={shopTab}
                      onChange={setShopTab}
                      track="skins"
                      tabs={[
                        { value: 'skins', label: gt('SKINS') },
                        { value: 'avatar', label: gt('AVATAR') },
                      ]}
                    />
                    {shopTab === 'skins' ? (
                      <SkinShop
                        coins={coins}
                        unlockedSkins={unlockedSkins}
                        equippedSkin={equippedSkin}
                        onUnlock={onUnlockSkin}
                        onEquip={onEquipSkin}
                        skyPackUnlocked={skyPackUnlocked}
                        equippedSky={equippedSky}
                        onUnlockSkyPack={onUnlockSkyPack}
                        onEquipSky={onEquipSky}
                      />
                    ) : (
                      <AvatarPicker
                        avatar={avatar}
                        unlockedPacks={unlockedAvatarPacks}
                        coins={coins}
                        onSelect={onSelectAvatar}
                        onUnlock={onUnlockAvatarPack}
                      />
                    )}
                  </View>
                ) : null}

                {view === 'settings' ? (
                  <ScrollView
                    style={styles.menuScroll}
                    contentContainerStyle={[
                      styles.menuScrollContent,
                      bottomPad,
                    ]}
                    showsVerticalScrollIndicator={false}
                    bounces={false}
                    nestedScrollEnabled
                    keyboardShouldPersistTaps="handled"
                  >
                    <Text style={styles.sectionLabel}>
                      {gt('AUDIO & FEEDBACK')}
                    </Text>
                    <View style={styles.linkCard}>
                      <ToggleRow
                        icon={SOUND_ICON}
                        label={gt('Sound effects')}
                        value={soundOn}
                        track="settings.sound"
                        onPress={onToggleSound}
                      />
                      <View style={styles.divider} />
                      <ToggleRow
                        icon={TAP_ICON}
                        label={gt('Button sounds')}
                        value={buttonSoundsOn}
                        track="settings.button_sounds"
                        onPress={onToggleButtonSounds}
                      />
                      <View style={styles.divider} />
                      <ToggleRow
                        icon={HAPTICS_ICON}
                        label={gt('Haptics')}
                        value={hapticsOn}
                        track="settings.haptics"
                        onPress={onToggleHaptics}
                      />
                    </View>

                    <Text style={styles.sectionLabel}>{gt('LANGUAGE')}</Text>
                    <View style={styles.linkCard}>
                      <ActionRow
                        icon={GLOBE_ICON}
                        label={gt('App language')}
                        value={currentLanguageName}
                        track="settings.language"
                        onPress={() => setView('language')}
                      />
                    </View>

                    <Text style={styles.sectionLabel}>{gt('ABOUT')}</Text>
                    <View style={styles.linkCard}>
                      <ActionRow
                        icon={PRIVACY_ICON}
                        label={gt('Privacy policy')}
                        external
                        track="settings.privacy_policy"
                        onPress={() => void Linking.openURL(PRIVACY_URL)}
                      />
                      <View style={styles.divider} />
                      <ActionRow
                        icon={FEEDBACK_ICON}
                        label={gt('Contact us')}
                        track="settings.contact"
                        onPress={onSendFeedback}
                      />
                    </View>

                    <View style={styles.linkCard}>
                      <ActionRow
                        icon={DELETE_ICON}
                        label={gt('Delete data')}
                        track="settings.delete_data"
                        onPress={confirmDeleteData}
                        destructive
                      />
                    </View>
                  </ScrollView>
                ) : null}
              </Animated.View>
            </GestureDetector>
          </Animated.View>
        </View>
        {modeSheetOpen ? (
          <PlayModeSheet
            daily={dailyMode}
            onPlay={onStartMode}
            onClose={() => setModeSheetOpen(false)}
          />
        ) : null}
      </GestureHandlerRootView>
    </Modal>
  );
}
