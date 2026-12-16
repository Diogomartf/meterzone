import { View } from 'react-native';

import { styles } from '@/game/menuSheetStyles';

/** How far the player's coins go toward a price, as a thin bar. */
export function CoinProgress({ coins, cost }: { coins: number; cost: number }) {
  const share = cost > 0 ? Math.min(1, Math.max(0, coins / cost)) : 1;
  return (
    <View style={styles.coinProgress}>
      <View style={[styles.coinProgressFill, { width: `${share * 100}%` }]} />
    </View>
  );
}
