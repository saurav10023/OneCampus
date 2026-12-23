import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CalendarClock, Check, ChevronRight, PartyPopper } from 'lucide-react-native';
import { Alert, Field } from './Ui';
import { useThemeTokens } from '@/styles/darkTheme';

const PickRow = ({ icon: Icon, title, file, onPress, disabled }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={file ? `${title} selected. Change photo` : `Choose ${title} photo`}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: dark ? (pressed ? colors.hover || '#141A28' : colors.inset || '#0C1018') : pressed ? colors.line : colors.inset,
          borderColor: dark ? 'rgba(255,255,255,0.10)' : colors.lineSoft,
        },
        disabled && { opacity: 0.55 },
      ]}
    >
      <View style={[styles.icon, { backgroundColor: dark ? colors.raised || '#0F141F' : colors.surface }]}>
        <Icon size={16} color={dark ? colors.accentSoft : colors.accent} />
      </View>
      <View style={styles.meta}>
        <Text style={[styles.title, { color: colors.ink }]}>{title}</Text>
        <Text style={[styles.sub, { color: colors.muted }]} numberOfLines={1}>
          {file ? file.fileName || 'Photo selected' : 'Choose a photo'}
        </Text>
      </View>
      {file ? <Check size={18} color={colors.okSolid} /> : <ChevronRight size={18} color={colors.faint} />}
    </Pressable>
  );
};

const ImportPickStep = ({ ttFile, holFile, onPickTt, onPickHol, apiKey, setApiKey, holText, setHolText, busy, status, progress, children }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <View style={styles.root}>
      <Alert type="warning">Beta: check every subject, class time and holiday before saving.</Alert>
      {children}

      <PickRow icon={CalendarClock} title="Class timetable" file={ttFile} onPress={onPickTt} disabled={busy} />
      <PickRow icon={PartyPopper} title="Holiday list" file={holFile} onPress={onPickHol} disabled={busy} />

      {(ttFile || holFile) && (
        <Field label="Gemini API key (for image reading)" value={apiKey} onChangeText={setApiKey} placeholder="Paste Gemini API key" type="password" />
      )}
      <Field
        as="textarea"
        rows={3}
        label="Or paste holiday list text"
        value={holText}
        onChangeText={setHolText}
        placeholder={'15 Aug Independence Day\n2 Oct Gandhi Jayanti'}
      />

      {busy && (
        <View style={{ gap: 4 }} accessibilityLiveRegion="polite">
          <View style={[styles.track, { backgroundColor: dark ? 'rgba(255,255,255,0.11)' : colors.track }]}>
            <View style={[styles.fill, { width: `${Math.round(progress * 100)}%`, backgroundColor: dark ? '#F4F4F5' : colors.accent }]} />
          </View>
          <Text style={[styles.sub, { color: colors.muted }]}>{status}… {Math.round(progress * 100)}%</Text>
        </View>
      )}

      <Text style={[styles.sub, styles.note, { color: colors.muted }]}>
        Nothing is saved until you review it on the next screen.
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 12, borderRadius: 16, borderWidth: 1 },
  icon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  meta: { flex: 1, minWidth: 0 },
  title: { fontSize: 14, fontWeight: '700' },
  sub: { fontSize: 12 },
  note: { textAlign: 'center' },
  track: { height: 4, borderRadius: 999, overflow: 'hidden' },
  fill: { height: 4, borderRadius: 999 },
});

export default ImportPickStep;