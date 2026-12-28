import { Platform, Vibration } from 'react-native';

export const triggerMarkHaptic = (kind = 'mark') => {
  if (process.env.JEST_WORKER_ID || Platform.OS === 'web') return;
  try {
    if (kind === 'error') {
      Vibration.vibrate([0, 16, 36, 16]);
    } else {
      Vibration.vibrate(10);
    }
  } catch {
    /* ignore if vibration permission/hardware unavailable */
  }
};
