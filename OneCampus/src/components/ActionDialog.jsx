import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Alert, Button, Field, Modal } from './Ui';
import { useThemeTokens } from '@/styles/darkTheme';

const ActionDialog = ({
  open,
  title,
  children,
  noteLabel,
  notePlaceholder,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'primary',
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
    <Modal open={open} onClose={() => !busy && onClose()} title={title}>
      <View style={{ gap: 14 }}>
        <Alert type="error">{error}</Alert>
        {children ? (
          typeof children === 'string' ? (
            <Text style={{ fontSize: 14, lineHeight: 20, color: colors.body }}>{children}</Text>
          ) : (
            children
          )
        ) : null}
        {noteLabel && (
          <Field
            as="textarea"
            label={noteLabel}
            rows={3}
            value={note}
            onChangeText={setNote}
            placeholder={notePlaceholder}
          />
        )}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button variant="glass" disabled={busy} onPress={onClose} style={{ flex: 1 }}>
            {cancelLabel}
          </Button>
          <Button variant={tone} loading={busy} onPress={() => onConfirm(note.trim())} style={{ flex: 1 }}>
            {confirmLabel}
          </Button>
        </View>
      </View>
    </Modal>
  );
};

export default ActionDialog;
