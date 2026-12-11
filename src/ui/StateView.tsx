import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { enter } from './motion';
import { Text } from './Text';
import { Button } from './Button';
import { Icon, IconName } from './icons';
import { color, space, themedStyles } from './tokens';

interface StateViewProps {
  icon?: IconName;
  title: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
  /** Secondary (outline) by default so a screen's single gold element stays elsewhere. */
  actionVariant?: 'primary' | 'secondary';
}

/** Designed empty / error / permission states. Left-aligned editorial layout, not a centered template. */
export function StateView({ icon, title, body, actionLabel, onAction, actionVariant = 'secondary' }: StateViewProps) {
  return (
    <Animated.View entering={enter.fade} style={styles.wrap}>
      {icon ? (
        <View style={styles.icon}>
          <Icon name={icon} size={28} color={color.text.tertiary} />
        </View>
      ) : null}
      <Text variant="h2">{title}</Text>
      {body ? (
        <Text variant="secondary" tone="secondary" style={styles.body}>
          {body}
        </Text>
      ) : null}
      {actionLabel && onAction ? (
        <Button
          title={actionLabel}
          onPress={onAction}
          variant={actionVariant}
          size="md"
          style={styles.action}
        />
      ) : null}
    </Animated.View>
  );
}

const styles = themedStyles(() => ({
  wrap: {
    paddingVertical: space.xxxl,
    alignItems: 'flex-start',
  },
  icon: {
    marginBottom: space.xl,
  },
  body: {
    marginTop: space.sm,
    maxWidth: 320,
  },
  action: {
    marginTop: space.xl,
    alignSelf: 'flex-start',
  },
}));
