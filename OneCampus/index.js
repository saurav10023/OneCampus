/**
 * @format
 */

import { AppRegistry, Platform } from 'react-native';
import App from './App';
import { name as appName } from './app.json';

if (Platform.OS !== 'web') {
  try {
    const mod = require('@notifee/react-native');
    const notifee = mod?.default || mod;
    notifee?.onBackgroundEvent?.(async () => {});
  } catch {
    /* ignore */
  }
}

AppRegistry.registerComponent(appName, () => App);
