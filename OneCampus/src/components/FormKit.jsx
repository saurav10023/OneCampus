import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Check, Pencil, RotateCcw, Trash2 } from 'lucide-react-native';
import { errMsg } from '@/api/endpoints';
import { Alert, Field, Modal } from './Ui';
import { useThemeTokens } from '@/styles/darkTheme';

/* ---------- glass helpers (same look as the Setups screen) ---------- */

const HAIR = StyleSheet.hairlineWidth;
const LINE = 'rgba(255,255,255,0.11)';
const SOLID = '#F4F4F5';
const ON_SOLID = '#111113';

const surface = (colors, dark, pressed) => ({
  borderWidth: HAIR,
  backgroundColor: dark ? `rgba(255,255,255,${pressed ? 0.1 : 0.065})` : pressed ? colors.inset : colors.surface,
  borderColor: dark ? LINE : colors.line,
  // Always set, so a selected chip or segment never keeps a stale top edge.
  borderTopColor: dark ? 'rgba(255,255,255,0.20)' : colors.line,
});

const alpha = (c, a, fallback) => {
  if (!/^#[0-9a-f]{6}$/i.test(c || '')) return fallback;
  const n = parseInt(c.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};

const tinted = (color, dark) => {
  const borderColor = alpha(color, dark ? 0.38 : 0.24, 'rgba(15,23,42,0.08)');
  return {
    borderWidth: HAIR,
    backgroundColor: alpha(color, dark ? 0.14 : 0.08, '#F1F5F9'),
    borderColor,
    borderTopColor: borderColor,
  };
};

const solid = (colors, dark) => {
  const fill = dark ? SOLID : colors.accent;
  return { backgroundColor: fill, borderColor: fill, borderTopColor: fill };
};

const onSolid = (dark) => (dark ? ON_SOLID : '#FFFFFF');

/** Compact button. variant: 'primary' | 'glass' | 'danger' */
const Btn = ({ variant = 'primary', loading, disabled, onPress, style, children }) => {
  const { colors, dark } = useThemeTokens();
  const off = Boolean(disabled || loading);
  const fg = variant === 'glass' ? colors.ink : variant === 'danger' ? colors.badIcon : onSolid(dark);
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityState={{ disabled: off, busy: Boolean(loading) }}
      style={({ pressed }) => [
        styles.btn,
        variant === 'glass'
          ? surface(colors, dark, pressed)
          : variant === 'danger'
            ? [tinted(colors.badSolid, dark), pressed && { opacity: 0.8 }]
            : [solid(colors, dark), pressed && { opacity: 0.88 }],
        off && { opacity: 0.5 },
        style,
      ]}
    >
      {loading ? <ActivityIndicator size="small" color={fg} /> : null}
      <Text style={[styles.btnText, { color: fg }]} numberOfLines={1}>
        {children}
      </Text>
    </Pressable>
  );
};

/** Rounded chip. Selected = solid fill. */
export const Chip = ({ label, sub, selected, onPress, disabled, icon: Icon, flex, minWidth = 56 }) => {
  const { colors, dark } = useThemeTokens();
  const fg = selected ? onSolid(dark) : colors.body;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: Boolean(selected), disabled: Boolean(disabled) }}
      style={({ pressed }) => [
        styles.chip,
        { minWidth },
        flex && { flex: 1, minWidth: 0 },
        surface(colors, dark, pressed),
        selected && solid(colors, dark),
        disabled && { opacity: 0.5 },
      ]}
    >
      {Icon ? <Icon size={14} color={fg} /> : selected ? <Check size={14} color={fg} /> : null}
      <Text style={[styles.btnText, { color: fg }]} numberOfLines={1}>
        {label}
      </Text>
      {sub ? (
        <Text style={[styles.meta, { color: selected ? fg : colors.muted, opacity: selected ? 0.75 : 1 }]} numberOfLines={1}>
          {sub}
        </Text>
      ) : null}
    </Pressable>
  );
};

/** Icon tile + title + optional subtitle + optional right slot. */
export const SectionHead = ({ icon: Icon, title, sub, right }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <View style={styles.head}>
      {Icon ? (
        <View style={[styles.headTile, { backgroundColor: dark ? 'rgba(255,255,255,0.08)' : alpha(colors.accent, 0.12, colors.brandBg) }]}>
          <Icon size={16} color={dark ? colors.ink : colors.accent} />
        </View>
      ) : null}
      <View style={styles.flex1}>
        <Text style={[styles.headTitle, { color: colors.ink }]} numberOfLines={1}>
          {title}
        </Text>
        {sub ? (
          <Text style={[styles.meta, { color: colors.muted }]} numberOfLines={2}>
            {sub}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  );
};

/** Small label above a group. */
export const GroupLabel = ({ children }) => {
  const { colors } = useThemeTokens();
  return <Text style={[styles.groupLabel, { color: colors.muted }]}>{children}</Text>;
};

/** Segmented switch. options: [{ key, label, icon? }] */
export const Segmented = ({ options, value, onChange, disabled }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <View style={[styles.segment, surface(colors, dark), disabled && { opacity: 0.5 }]}>
      {options.map((o) => {
        const on = o.key === value;
        const Icon = o.icon;
        const fg = on ? onSolid(dark) : colors.body;
        return (
          <Pressable
            key={o.key}
            disabled={disabled}
            onPress={() => onChange(o.key)}
            hitSlop={{ top: 5, bottom: 5 }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={[styles.segItem, on && { backgroundColor: dark ? SOLID : colors.accent }]}
          >
            {Icon ? <Icon size={14} color={fg} /> : null}
            <Text style={[styles.btnText, { color: fg }]} numberOfLines={1}>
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
  const { colors, dark } = useThemeTokens();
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
    <View style={styles.footer}>
      <View style={[styles.warning, tinted(colors.warnSolid, dark)]}>
        <Text style={[styles.dialogText, { color: colors.warnFg }]}>You have unsaved changes. Discard them?</Text>
      </View>
      <View style={styles.footerRow}>
        <Btn variant="danger" onPress={onClose} style={styles.grow}>
          Discard changes
        </Btn>
        <Btn variant="glass" onPress={() => setDiscard(false)} style={styles.grow}>
          Keep editing
        </Btn>
      </View>
    </View>
  ) : (
    <View style={styles.footer}>
      {error ? <Alert type="error">{error}</Alert> : null}
      <View style={styles.footerRow}>
        <Btn variant="glass" disabled={saving} onPress={requestClose} style={styles.grow}>
          Cancel
        </Btn>
        {extra}
        <Btn loading={saving} onPress={onSubmit} style={styles.grow}>
          {submitLabel}
        </Btn>
      </View>
    </View>
  );

  return (
    <Modal open={Boolean(open)} onClose={requestClose} title={title} footer={footer}>
      <View style={styles.formBody}>{children}</View>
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
        <View style={styles.footer}>
          {error ? <Alert type="error">{error}</Alert> : null}
          <View style={styles.footerRow}>
            <Btn variant="glass" disabled={busy} onPress={onClose} style={styles.grow}>
              Cancel
            </Btn>
            <Btn
              variant={tone === 'danger' ? 'danger' : 'primary'}
              loading={busy}
              onPress={() => onConfirm?.(note.trim())}
              style={styles.grow}
            >
              {confirmLabel}
            </Btn>
          </View>
        </View>
      }
    >
      <View style={styles.formBody}>
        {message ? <Text style={[styles.dialogText, { color: colors.body }]}>{message}</Text> : null}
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

/** 36px glass icon button used inside list rows. */
export const IconBtn = ({ label, danger, onClick, onPress, children }) => {
  const { colors, dark } = useThemeTokens();
  return (
    <Pressable
      onPress={onPress || onClick}
      accessibilityLabel={label}
      accessibilityRole="button"
      hitSlop={4}
      style={({ pressed }) => [
        styles.iconBtn,
        danger && pressed ? tinted(colors.badSolid, dark) : surface(colors, dark, pressed),
      ]}
    >
      {children}
    </Pressable>
  );
};

/** Row Edit + Withdraw/Restore action buttons. */
export const RowActions = ({ withdrawn, onEdit, onToggle }) => {
  const { colors } = useThemeTokens();
  return (
    <View style={styles.rowActions}>
      {!withdrawn && onEdit ? (
        <IconBtn label="Edit" onPress={onEdit}>
          <Pencil size={15} color={colors.body} />
        </IconBtn>
      ) : null}
      <IconBtn label={withdrawn ? 'Restore' : 'Withdraw'} danger={!withdrawn} onPress={onToggle}>
        {withdrawn ? <RotateCcw size={15} color={colors.body} /> : <Trash2 size={15} color={colors.badIcon} />}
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
  flex1: { flex: 1, minWidth: 0 },
  grow: { flex: 1 },
  meta: { fontSize: 11.5, lineHeight: 16 },

  btn: { minHeight: 36, borderRadius: 10, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  btnText: { fontSize: 12.5, fontWeight: '700' },
  chip: { height: 36, paddingHorizontal: 12, borderRadius: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },

  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headTile: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  headTitle: { fontSize: 13.5, lineHeight: 18, fontWeight: '700' },
  groupLabel: { fontSize: 11.5, lineHeight: 16, fontWeight: '700' },

  segment: { flexDirection: 'row', borderRadius: 12, padding: 3, gap: 3 },
  segItem: { flex: 1, height: 34, borderRadius: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },

  formBody: { gap: 10, paddingTop: 2 },
  footer: { gap: 8 },
  footerRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dialogText: { fontSize: 13, lineHeight: 19 },
  warning: { borderRadius: 12, padding: 10 },

  iconBtn: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  rowActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },

  formLabelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 4, paddingHorizontal: 2 },
  formLabelText: { fontSize: 12.5, fontWeight: '700' },
});