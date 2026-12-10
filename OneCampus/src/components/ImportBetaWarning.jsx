import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AlertTriangle, CheckCircle2, Eye, FlaskConical, ShieldAlert } from 'lucide-react-native';
import { Badge, Button, Modal } from '@/components/Ui';
import { useThemeTokens } from '@/styles/darkTheme';

const HAIR = StyleSheet.hairlineWidth;

/**
 * Compact amber Beta pill shown on image-import buttons and cards.
 */
export const BetaBadge = ({ label = 'Beta', style }) => (
  <Badge tone="amber" style={[{ height: 20, paddingHorizontal: 7 }, style]}>
    {label}
  </Badge>
);

const REVIEW_POINTS = [
  'Verify every extracted subject name, code, and credit count',
  'Double-check weekdays, start/end times, and merged lab slots',
  'Confirm holiday dates and academic event titles before saving',
];

/**
 * Warning dialog shown before opening any image-import flow so users know
 * image recognition is in Beta and requires careful manual review.
 */
export const ImportBetaModal = ({ open, onClose, onContinue }) => {
  const { colors } = useThemeTokens();

  return (
    <Modal
      open={Boolean(open)}
      onClose={onClose}
      title="Image import"
      footer={
        <View style={styles.footerRow}>
          <Button variant="glass" onPress={onClose} style={styles.flex}>
            Cancel
          </Button>
          <Button onPress={onContinue} style={styles.flex}>
            <Eye size={15} color="#FFFFFF" />
            <Text style={styles.btnText}>I understand, continue</Text>
          </Button>
        </View>
      }
    >
      <View style={styles.wrap}>
        <View style={[styles.heroCard, { backgroundColor: colors.warnBg, borderColor: colors.warnLine }]}>
          <View style={styles.heroTop}>
            <View style={[styles.iconTile, { backgroundColor: colors.surface, borderColor: colors.warnLine }]}>
              <AlertTriangle size={20} color={colors.warnIcon} />
            </View>
            <View style={styles.heroTitleWrap}>
              <View style={styles.badgeRow}>
                <View style={[styles.pill, { backgroundColor: colors.surface, borderColor: colors.warnLine }]}>
                  <FlaskConical size={11} color={colors.warnFg} />
                  <Text style={[styles.pillText, { color: colors.warnFg }]}>BETA VERSION</Text>
                </View>
              </View>
              <Text style={[styles.heroTitle, { color: colors.ink }]}>
                Detailed review required
              </Text>
            </View>
          </View>

          <Text style={[styles.heroBody, { color: colors.body }]}>
            Automatic image import is currently a <Text style={{ fontWeight: '700', color: colors.ink }}>Beta feature</Text>.
            Screenshots and photos can misread text, skip cells, or split multi-hour labs. Always inspect every extracted item carefully before saving.
          </Text>
        </View>

        <View style={[styles.checkCard, { backgroundColor: colors.inset, borderColor: colors.line }]}>
          <View style={styles.checkHeader}>
            <ShieldAlert size={14} color={colors.warnIcon} />
            <Text style={[styles.checkTitle, { color: colors.muted }]}>CHECK BEFORE SAVING</Text>
          </View>
          <View style={styles.checkList}>
            {REVIEW_POINTS.map((point) => (
              <View key={point} style={styles.checkRow}>
                <CheckCircle2 size={15} color={colors.warnIcon} style={{ marginTop: 2 }} />
                <Text style={[styles.checkText, { color: colors.body }]}>{point}</Text>
              </View>
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  wrap: { gap: 14, paddingTop: 4 },
  heroCard: {
    borderRadius: 16,
    borderWidth: HAIR,
    padding: 16,
    gap: 12,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconTile: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: HAIR,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitleWrap: { flex: 1, minWidth: 0, gap: 4 },
  badgeRow: { flexDirection: 'row', alignItems: 'center' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 999,
    borderWidth: HAIR,
  },
  pillText: { fontSize: 10.5, fontWeight: '700', letterSpacing: 0.6 },
  heroTitle: { fontSize: 17, fontWeight: '800', letterSpacing: -0.3 },
  heroBody: { fontSize: 13.5, lineHeight: 20 },
  checkCard: {
    borderRadius: 14,
    borderWidth: HAIR,
    padding: 14,
    gap: 10,
  },
  checkHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  checkTitle: { fontSize: 11, fontWeight: '700', letterSpacing: 0.7 },
  checkList: { gap: 8 },
  checkRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  checkText: { flex: 1, fontSize: 13, lineHeight: 19 },
  footerRow: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  btnText: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '600' },
});
