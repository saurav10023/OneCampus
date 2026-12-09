import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Pencil, RotateCcw, Trash2 } from 'lucide-react-native';
import { errMsg } from '@/api/endpoints';
import { Alert, Button, Field, Modal } from './Ui';
import { useThemeTokens } from '@/styles/darkTheme';

export const focusFirstInvalid = () => {};

export const FormModal = ({
  open,
  onClose,
  title,
  onSubmit,
  submitLabel,
  saving,
  dirty,
  error,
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
    onClose();
  };

  const footer = discard ? (
    <View style={{ gap: 10 }}>
      <Alert type="warning">You have unsaved changes. Discard them?</Alert>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button variant="glass" onPress={() => setDiscard(false)} style={{ flex: 1 }}>
          Keep editing
        </Button>
        <Button variant="danger" onPress={onClose} style={{ flex: 1 }}>
          Discard changes
        </Button>
      </View>
    </View>
  ) : (
    <View style={{ gap: 10 }}>
      <Alert type="error">{error}</Alert>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'flex-end' }}>
        <Button variant="glass" disabled={saving} onPress={requestClose} style={{ flex: 1 }}>
          Cancel
        </Button>
        {extra}
        <Button
          loading={saving}
          onPress={(e) => onSubmit?.({ preventDefault: () => {}, ...(e || {}) })}
          style={{ flex: 1 }}
        >
          {submitLabel}
        </Button>
      </View>
    </View>
  );

  return (
    <Modal open={open} onClose={requestClose} title={title} footer={footer}>
      <View style={{ gap: 14, paddingTop: 4 }}>{children}</View>
    </Modal>
  );
};

export const NoteDialog = ({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  tone = 'danger',
  busy,
  error,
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
      open={open}
      onClose={() => !busy && onClose()}
      title={title}
      footer={
        <View style={{ gap: 10 }}>
          <Alert type="error">{error}</Alert>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button variant="glass" disabled={busy} onPress={onClose} style={{ flex: 1 }}>
              Cancel
            </Button>
            <Button variant={tone} loading={busy} onPress={() => onConfirm(note.trim())} style={{ flex: 1 }}>
              {confirmLabel}
            </Button>
          </View>
        </View>
      }
    >
      <View style={{ gap: 14, paddingTop: 4 }}>
        {message ? <Text style={{ fontSize: 14, lineHeight: 20, color: colors.body }}>{message}</Text> : null}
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

export const useNoteDialog = () => {
  const [cfg, setCfg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const ask = (c) => {
    setError('');
    setCfg(c);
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

export const IconBtn = ({ label, danger, onClick, onPress, children }) => {
  const { colors } = useThemeTokens();
  return (
    <Pressable
      onPress={onPress || onClick}
      accessibilityLabel={label}
      accessibilityRole="button"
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

export const RowActions = ({ withdrawn, onEdit, onToggle }) => {
  const { colors } = useThemeTokens();
  return (
    <View style={{ flexDirection: 'row', gap: 2 }}>
      {!withdrawn && onEdit && (
        <IconBtn label="Edit" onPress={onEdit}>
          <Pencil size={16} color={colors.body} />
        </IconBtn>
      )}
      <IconBtn label={withdrawn ? 'Restore' : 'Withdraw'} danger={!withdrawn} onPress={onToggle}>
        {withdrawn ? <RotateCcw size={16} color={colors.body} /> : <Trash2 size={16} color={colors.badIcon} />}
      </IconBtn>
    </View>
  );
};

export const FormLabel = ({ children, right }) => {
  const { colors } = useThemeTokens();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 6 }}>
      <Text style={{ fontSize: 13, fontWeight: '500', color: colors.body }}>{children}</Text>
      {right}
    </View>
  );
};

const SKIP = new Set(['of', 'and', '&', 'the', 'to', 'in', 'for']);
export const shortOf = (name = '', code = '') => {
  if (code && String(code).trim()) return String(code).trim().toUpperCase();
  const words = String(name)
    .trim()
    .split(/\s+/)
    .filter((w) => /[A-Za-z0-9]/.test(w) && !SKIP.has(w.toLowerCase()));
  if (words.length >= 2) return words.slice(0, 4).map((w) => w[0]).join('').toUpperCase();
  return String(name).trim().slice(0, 5);
};
