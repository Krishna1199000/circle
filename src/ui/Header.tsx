import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Text } from './Text';
import { IconButton } from './IconButton';
import { space, themedStyles } from './tokens';

interface HeaderProps {
  overline?: string;
  title?: string;
  back?: boolean;
  /** Replaces the default "go back" (which falls back to the start screen when there's no history) */
  onBack?: () => void;
  right?: React.ReactNode;
}

/** Screen header: optional back arrow, small overline, serif title. Left-aligned — never centered-everything. */
export function Header({ overline, title, back, onBack, right }: HeaderProps) {
  const router = useRouter();
  const goBack = onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')));
  return (
    <View style={styles.wrap}>
      {back || right ? (
        <View style={styles.bar}>
          {back ? (
            <View style={styles.back}>
              <IconButton name="back" onPress={goBack} accessibilityLabel="Back" />
            </View>
          ) : (
            <View />
          )}
          {right}
        </View>
      ) : null}
      {overline ? (
        <Text variant="overline" tone="tertiary">
          {overline}
        </Text>
      ) : null}
      {title ? (
        <Text variant="h1" accessibilityRole="header" style={overline ? styles.titleAfterOverline : undefined}>
          {title}
        </Text>
      ) : null}
    </View>
  );
}

const styles = themedStyles(() => ({
  wrap: {
    paddingTop: space.sm,
    paddingBottom: space.xl,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: space.lg,
    minHeight: 44,
  },
  back: {
    marginLeft: -space.md,
  },
  titleAfterOverline: {
    marginTop: space.sm,
  },
}));
