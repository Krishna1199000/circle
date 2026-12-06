import { Alert, Platform } from 'react-native';

/** A yes/no question with a destructive action. Resolves true when confirmed. */
export function confirm(title: string, body: string, action = 'Delete'): Promise<boolean> {
  if (Platform.OS === 'web') {
    // Alert has no buttons on web
    return Promise.resolve(typeof window !== 'undefined' && window.confirm(`${title}\n\n${body}`));
  }
  return new Promise((resolve) =>
    Alert.alert(title, body, [
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
      { text: action, style: 'destructive', onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) }),
  );
}
