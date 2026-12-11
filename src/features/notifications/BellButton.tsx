import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { IconButton, Text, color, font, radius, themedStyles } from '@/ui';

/** Bell with the number of unread notifications. Opens the notifications list. */
export function BellButton({ count }: { count: number }) {
  const router = useRouter();
  return (
    <View>
      <IconButton
        name="bell"
        onPress={() => router.push('/explore/alerts')}
        accessibilityLabel={count ? `Notifications, ${count} unread` : 'Notifications'}
      />
      {count > 0 ? (
        <View style={styles.badge} pointerEvents="none">
          <Text numeric maxFontSizeMultiplier={1.2} style={styles.count}>{count > 9 ? '9+' : count}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** Small count bubble for tab icons and buttons. */
export function CountBubble({ count, style }: { count: number; style?: object }) {
  if (count <= 0) return null;
  return (
    <View style={[styles.badge, style]} pointerEvents="none">
      <Text numeric maxFontSizeMultiplier={1.2} style={styles.count}>{count > 9 ? '9+' : count}</Text>
    </View>
  );
}

const styles = themedStyles(() => ({
  badge: {
    position: 'absolute',
    top: 4,
    right: 4,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.accent.primary,
    borderWidth: 2,
    borderColor: color.bg.base,
  },
  count: {
    fontFamily: font.sansBold,
    fontSize: 11,
    lineHeight: 13,
    color: color.accent.on,
  },
}));
