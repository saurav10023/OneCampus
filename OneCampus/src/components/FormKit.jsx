import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Check, Pencil, RotateCcw, Trash2 } from 'lucide-react-native';
import { errMsg } from '@/api/endpoints';
import { Alert, Button, Field, Modal } from './Ui';
import { useThemeTokens } from '@/styles/darkTheme';

/** Pill / rounded chip. Selected = accent fill with white text. 44 px tall. */
export const Chip = ({ label, sub, selected, onPress, disabled, icon: Icon, flex, minWidth = 56 }) => {
  const { colors } = useThemeTokens();
  const fg = selected ? '#FFFFFF' : colors.body;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: Boolean(selected), disabled: Boolean(disabled) }}
      style={({ pressed }) => [
        styles.chip,
        { minWidth },
        flex && { flex: 1, minWidth: 0 },
        selected
          ? { backgroundColor: colors.accent, borderColor: colors.accent }
          : { backgroundColor: pressed ? colors.inset : colors.surface, borderColor: colors.line },
        disabled && { opacity: 0.55 },
      ]}
    >
      {Icon ? <Icon size={14} color={fg} /> : selected ? <Check size={14} color="#FFFFFF" /> : null}
      <Text style={[styles.chipText, { color: fg }]} numberOfLines={1}>
        {label}
      </Text>
      {sub ? (
        <Text style={[styles.chipSub, { color: selected ? 'rgba(255,255,255,0.8)' : colors.muted }]} numberOfLines={1}>
          {sub}
        </Text>
      ) : null}
    </Pressable>
  );
};

/** Icon tile + title + optional one-line subtitle + optional right slot. */
export const SectionHead = ({ icon: Icon, title, sub, right }) => {
  const { colors } = useThemeTokens();
  return (
    <View style={styles.head}>
      {Icon ? (
        <View style={[styles.headTile, { backgroundColor: colors.brandBg }]}>
          <Icon size={17} color={colors.accent} />
        </View>
      ) : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.headTitle, { color: colors.ink }]} numberOfLines={1}>
          {title}
        </Text>
        {sub ? (
          <Text style={[styles.headSub, { color: colors.muted }]} numberOfLines={2}>
            {sub}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  );
};

/** Small uppercase label above a group. */
export const GroupLabel = ({ children }) => {
  const { colors } = useThemeTokens();
  return <Text style={[styles.groupLabel, { color: colors.muted }]}>{children}</Text>;
};

/** Segmented switch. options: [{ key, label, icon? }] */
export const Segmented = ({ options, value, onChange, disabled }) => {
  const { colors } = useThemeTokens();
  return (
    <View style={[styles.segment, { backgroundColor: colors.inset, borderColor: colors.line }]}>
      {options.map((o) => {
        const on = o.key === value;
        const Icon = o.icon;
        return (
          <Pressable
            key={o.key}
            disabled={disabled}
            onPress={() => onChange(o.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={({ pressed }) => [
              styles.segItem,
              on
                ? { backgroundColor: colors.surface, borderColor: colors.line }
                : { backgroundColor: pressed ? colors.line : 'transparent', borderColor: 'transparent' },
            ]}
          >
            {Icon ? <Icon size={15} color={on ? colors.accent : colors.muted} /> : null}
            <Text style={[styles.segText, { color: on ? colors.ink : colors.muted, fontWeight: on ? '700' : '600' }]}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
};

/** Mobile modal form with sticky footer, error banner, and unsaved-changes confirmation. */
export const FormModal = ({
  open,
  onClose,
  title,
  onSubmit,
  submitLabel = 'Save',
  saving = false,
  dirty = false,
  error = '',
  extra,
  children,
}) => {
  const [discard, setDiscard] = useState(false);

  useEffect(() => {
    if (open) setDiscard(false);
  }, [open]);

  const requestClose = () => {
    if (saving) return;
    if (dirty && !discard) return setDiscard(true);
    onClose?.();
  };

  const footer = discard ? (
    <View style={{ gap: 10 }}>
      <Alert type="warning">You have unsaved changes. Discard them?</Alert>
      <View style={styles.footerRow}>
        <Button variant="danger" onPress={onClose} style={{ flex: 1 }}>
          Discard changes
        </Button>
        <Button variant="glass" onPress={() => setDiscard(false)} style={{ flex: 1 }}>
          Keep editing
        </Button>
      </View>
    </View>
  ) : (
    <View style={{ gap: 10 }}>
      {error ? <Alert type="error">{error}</Alert> : null}
      <View style={styles.footerRow}>
        <Button variant="glass" disabled={saving} onPress={requestClose} style={{ flex: 1 }}>
          Cancel
        </Button>
        {extra}
        <Button loading={saving} onPress={onSubmit} style={{ flex: 1 }}>
          {submitLabel}
        </Button>
      </View>
    </View>
  );

  return (
    <Modal open={Boolean(open)} onClose={requestClose} title={title} footer={footer}>
      <View style={{ gap: 14, paddingTop: 2 }}>{children}</View>
    </Modal>
  );
};

/** Confirmation dialog with an optional note input. */
export const NoteDialog = ({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  tone = 'danger',
  busy = false,
  error = '',
  onConfirm,
  onClose,
}) => {
  const { colors } = useThemeTokens();
  const [note, setNote] = useState('');

  useEffect(() => {
    if (open) setNote('');
  }, [open]);

  return (
    <Modal
      open={Boolean(open)}
      onClose={() => !busy && onClose?.()}
      title={title}
      footer={
        <View style={{ gap: 10 }}>
          {error ? <Alert type="error">{error}</Alert> : null}
          <View style={styles.footerRow}>
            <Button variant="glass" disabled={busy} onPress={onClose} style={{ flex: 1 }}>
              Cancel
            </Button>
            <Button
              variant={tone}
              loading={busy}
              onPress={() => onConfirm?.(note.trim())}
              style={{ flex: 1 }}
            >
              {confirmLabel}
            </Button>
          </View>
        </View>
      }
    >
      <View style={{ gap: 12, paddingTop: 2 }}>
        {message ? (
          <Text style={{ fontSize: 14, lineHeight: 20, color: colors.body }}>{message}</Text>
        ) : null}
        <Field
          label="Note (optional)"
          value={note}
          onChangeText={setNote}
          maxLength={200}
          placeholder="Shown in the history"
        />
      </View>
    </Modal>
  );
};

/** Hook returning `[ask, dialog]` for note-based confirmation prompts. */
export const useNoteDialog = () => {
  const [cfg, setCfg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const ask = (nextCfg) => {
    setError('');
    setCfg(nextCfg);
  };

  const dialog = (
    <NoteDialog
      open={Boolean(cfg)}
      title={cfg?.title}
      message={cfg?.message}
      confirmLabel={cfg?.confirmLabel}
      tone={cfg?.tone}
      busy={busy}
      error={error}
      onClose={() => setCfg(null)}
      onConfirm={async (note) => {
        setBusy(true);
        setError('');
        try {
          await cfg.run(note);
          setCfg(null);
        } catch (e) {
          setError(errMsg(e, 'That did not work. Try again.'));
        } finally {
          setBusy(false);
        }
      }}
    />
  );

  return [ask, dialog];
};

/** 40px touch icon button used inside list rows. */
export const IconBtn = ({ label, danger, onClick, onPress, children }) => {
  const { colors } = useThemeTokens();
  return (
    <Pressable
      onPress={onPress || onClick}
      accessibilityLabel={label}
      accessibilityRole="button"
      hitSlop={4}
      style={({ pressed }) => ({
        width: 40,
        height: 40,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? (danger ? colors.badBg : colors.inset) : 'transparent',
      })}
    >
      {children}
    </Pressable>
  );
};

/** Row Edit + Withdraw/Restore action buttons. */
export const RowActions = ({ withdrawn, onEdit, onToggle }) => {
  const { colors } = useThemeTokens();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
      {!withdrawn && onEdit ? (
        <IconBtn label="Edit" onPress={onEdit}>
          <Pencil size={16} color={colors.body} />
        </IconBtn>
      ) : null}
      <IconBtn label={withdrawn ? 'Restore' : 'Withdraw'} danger={!withdrawn} onPress={onToggle}>
        {withdrawn ? (
          <RotateCcw size={16} color={colors.body} />
        ) : (
          <Trash2 size={16} color={colors.badIcon} />
        )}
      </IconBtn>
    </View>
  );
};

/** Sentence-case form section label with optional right action slot. */
export const FormLabel = ({ children, right }) => {
  const { colors } = useThemeTokens();
  return (
    <View style={styles.formLabelRow}>
      <Text style={[styles.formLabelText, { color: colors.body }]}>{children}</Text>
      {right}
    </View>
  );
};

const SKIP = new Set(['of', 'and', '&', 'the', 'to', 'in', 'for']);

/** Short badge code for a subject (its code, or initials, or first 5 chars). */
export const shortOf = (name = '', code = '') => {
  if (code && String(code).trim()) return String(code).trim().toUpperCase();
  const words = String(name)
    .trim()
    .split(/\s+/)
    .filter((w) => /[A-Za-z0-9]/.test(w) && !SKIP.has(w.toLowerCase()));
  if (words.length >= 2) {
    return words
      .slice(0, 4)
      .map((w) => w[0])
      .join('')
      .toUpperCase();
  }
  return String(name).trim().slice(0, 5);
};

const styles = StyleSheet.create({
  chip: {
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  chipText: { fontSize: 14, fontWeight: '700' },
  chipSub: { fontSize: 12, fontWeight: '500' },

  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headTile: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  headTitle: { fontSize: 15.5, fontWeight: '700' },
  headSub: { fontSize: 12.5, lineHeight: 17, marginTop: 1 },

  groupLabel: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8 },

  segment: {
    flexDirection: 'row',
    padding: 3,
    gap: 3,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  segItem: {
    flex: 1,
    height: 38,
    borderRadius: 11,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  segText: { fontSize: 13.5 },

  footerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  formLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 6,
    paddingHorizontal: 2,
  },
  formLabelText: {
    fontSize: 13,
    fontWeight: '500',
  },
});
