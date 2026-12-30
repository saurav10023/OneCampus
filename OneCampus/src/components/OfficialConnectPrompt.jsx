import React, { useCallback, useContext, useEffect, useState } from 'react';
import { LayoutAnimation, Platform, Pressable, StyleSheet, Text, UIManager, View } from 'react-native';
import { ArrowRight, ChevronDown, Link2 } from 'lucide-react-native';
import { officialApi } from '@/api/endpoints';
import { AuthContext } from '@/context/AuthContext';
import { useNetworkOffline } from '@/lib/offlineQueue';
import { useNavigate } from '@/lib/router';
import { useThemeTokens } from '@/styles/darkTheme';
import { Button, Modal } from '@/components/Ui';
import OfficialJoin from '@/components/OfficialJoin';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const HAIR = StyleSheet.hairlineWidth;

const formatShortDate = (s) => {
  if (!s) return '';
  const [y, m, d] = String(s).slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return '';
  try {
    return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  } catch {
    return String(s).slice(0, 10);
  }
};

/**
 * Compact collapsible reminder shown when a setup is not linked to an official schedule
 * and a matching published CR schedule is available for its year, semester, branch and section.
 */
export default function OfficialConnectPrompt({ setup, onConnected, style }) {
  const user = useContext(AuthContext)?.user;
  const isGeneral = user?.campusMode === 'general';
  const { colors, dark } = useThemeTokens();
  const navigate = useNavigate();
  const netOffline = useNetworkOffline();
  const setupId = setup?._id;
  const archived = setup?.status === 'archived';
  const alreadyLinked = Boolean(setup?.officialScheduleId);

  const [joinable, setJoinable] = useState([]);
  const [expanded, setExpanded] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [joinedInModal, setJoinedInModal] = useState(false);

  const checkAvailability = useCallback(async () => {
    if (isGeneral || !setupId || archived || alreadyLinked || netOffline) {
      setJoinable([]);
      return false;
    }
    try {
      const [status, list] = await Promise.all([
        officialApi.status(setupId),
        officialApi.listJoinable(setupId),
      ]);
      const linked = Boolean(
        status &&
          (status.officialStatus === 'joined' ||
            status.joined ||
            status.isJoined ||
            status.officialScheduleId)
      );
      if (linked) {
        setJoinable([]);
        return true;
      }
      setJoinable(Array.isArray(list) ? list : []);
      return false;
    } catch {
      setJoinable([]);
      return false;
    }
  }, [isGeneral, setupId, archived, alreadyLinked, netOffline]);

  useEffect(() => {
    let active = true;
    if (!setupId || archived || alreadyLinked || netOffline) {
      setJoinable([]);
      return undefined;
    }
    checkAvailability().then((linked) => {
      if (!active && linked) return;
    });
    return () => {
      active = false;
    };
  }, [setupId, archived, alreadyLinked, netOffline, checkAvailability]);

  if (!setupId || archived || alreadyLinked || netOffline || !joinable.length) return null;

  const first = joinable[0];
  const scopeText = [
    [first.semesterLabel, first.academicYear].filter(Boolean).join(', '),
    [first.branch, first.section && `Sec ${first.section}`].filter(Boolean).join(' '),
  ]
    .filter(Boolean)
    .join(' · ');

  const toggle = () => {
    LayoutAnimation.configureNext(LayoutAnimation.create(160, 'easeInEaseOut', 'opacity'));
    setExpanded((v) => !v);
  };

  const handleCloseModal = async () => {
    setModalOpen(false);
    if (joinedInModal) {
      setJoinedInModal(false);
      await onConnected?.();
      return;
    }
    const nowLinked = await checkAvailability();
    if (nowLinked) await onConnected?.();
  };

  const handleJoined = async (result) => {
    setJoinedInModal(false);
    setModalOpen(false);
    setJoinable([]);
    await onConnected?.(result);
  };

  return (
    <>
      <View
        style={[
          st.card,
          {
            backgroundColor: colors.infoBg,
            borderColor: colors.infoLine,
          },
          style,
        ]}
      >
        <View style={st.headerRow}>
          <Pressable
            onPress={toggle}
            accessibilityRole="button"
            accessibilityState={{ expanded }}
            accessibilityLabel={`Official schedule available for ${scopeText || 'your class'}. Tap to ${expanded ? 'collapse' : 'expand'}`}
            style={({ pressed }) => [st.headerTrigger, pressed && { opacity: 0.78 }]}
          >
            <View
              style={[
                st.iconTile,
                { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.infoLine },
              ]}
            >
              <Link2 size={15} color={colors.infoIcon} />
            </View>
            <View style={st.flex}>
              <Text numberOfLines={1} style={[st.title, { color: colors.ink }]}>
                Official schedule available{joinable.length > 1 ? ` (${joinable.length})` : ''}
              </Text>
              <Text numberOfLines={1} style={[st.sub, { color: colors.muted }]}>
                {scopeText || 'Tap to view & connect your class timetable'}
              </Text>
            </View>
            <ChevronDown
              size={16}
              color={colors.infoIcon}
              style={{ transform: [{ rotate: expanded ? '180deg' : '0deg' }] }}
            />
          </Pressable>

          <Pressable
            onPress={() => {
              setJoinedInModal(false);
              setModalOpen(true);
            }}
            accessibilityRole="button"
            accessibilityLabel="Connect official schedule"
            style={({ pressed }) => [
              st.connectBtn,
              { backgroundColor: colors.accent, opacity: pressed ? 0.88 : 1 },
            ]}
          >
            <Text style={[st.connectBtnText, { color: '#FFFFFF' }]}>Connect</Text>
            <ArrowRight size={13} color="#FFFFFF" />
          </Pressable>
        </View>

        {expanded ? (
          <View style={[st.body, { borderTopColor: colors.infoLine }]}>
            {joinable.map((s, idx) => {
              const dates =
                s.semesterStart && s.semesterEnd
                  ? `${formatShortDate(s.semesterStart)} – ${formatShortDate(s.semesterEnd)}`
                  : '';
              const counts = [
                s.subjectCount != null ? `${s.subjectCount} subjects` : null,
                s.classCount != null ? `${s.classCount} weekly classes` : null,
                dates || null,
              ]
                .filter(Boolean)
                .join(' · ');
              return (
                <View
                  key={s.id || s._id || idx}
                  style={[
                    st.itemBox,
                    {
                      backgroundColor: dark ? colors.inset : colors.surface,
                      borderColor: colors.infoLine,
                    },
                  ]}
                >
                  <Text style={[st.itemTitle, { color: colors.ink }]}>
                    {[s.branch, s.section && `Section ${s.section}`, s.semesterLabel, s.academicYear]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                  {counts ? <Text style={[st.itemMeta, { color: colors.muted }]}>{counts}</Text> : null}
                </View>
              );
            })}

            <Text style={[st.helper, { color: colors.body }]}>
              Connect to keep your classes, quizzes, exams, and holidays in sync with your CR.
            </Text>

            <View style={st.bodyActions}>
              <Button
                icon={Link2}
                onPress={() => {
                  setJoinedInModal(false);
                  setModalOpen(true);
                }}
                style={st.actionFlex}
              >
                Connect now
              </Button>
              <Button
                variant="glass"
                onPress={() => navigate('/official')}
                style={st.actionFlex}
              >
                Open Official page
              </Button>
            </View>
          </View>
        ) : null}
      </View>

      <Modal open={modalOpen} onClose={handleCloseModal} title="Connect official schedule">
        <OfficialJoin
          setupId={setupId}
          onJoined={(res) => {
            setJoinedInModal(true);
            handleJoined(res);
          }}
        />
      </Modal>
    </>
  );
}

const st = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  card: {
    borderRadius: 22,
    borderWidth: 1,
    overflow: 'hidden',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingLeft: 12,
    paddingRight: 12,
  },
  headerTrigger: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 38,
  },
  iconTile: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 13.5, fontWeight: '600', lineHeight: 18 },
  sub: { fontSize: 12, lineHeight: 16 },
  connectBtn: {
    minHeight: 36,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  connectBtnText: { fontSize: 12.5, fontWeight: '600' },
  body: {
    borderTopWidth: HAIR,
    padding: 12,
    gap: 8,
  },
  itemBox: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 2,
  },
  itemTitle: { fontSize: 13, fontWeight: '700', lineHeight: 18 },
  itemMeta: { fontSize: 12, lineHeight: 16 },
  helper: { fontSize: 12, lineHeight: 17 },
  bodyActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  actionFlex: { flex: 1, minWidth: 130 },
});
