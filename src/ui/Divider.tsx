import React from 'react';
import { StyleSheet, View } from 'react-native';
import { color, hairline, themedStyles } from './tokens';

/** Hairline divider — preferred over boxing things in cards. */
export function Divider({ inset = 0, vertical = 0 }: { inset?: number; vertical?: number }) {
  return <View style={[styles.line, { marginLeft: inset, marginVertical: vertical }]} />;
}

const styles = themedStyles(() => ({
  line: {
    height: hairline,
    backgroundColor: color.line.subtle,
  },
}));
