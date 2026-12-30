import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Clipboard,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  BookOpen,
  CalendarClock,
  Check,
  ClipboardPaste,
  Copy,
  Download,
  ExternalLink,
  Filter,
  Globe,
  Link2,
  RefreshCw,
  Search,
  Share2,
  Sparkles,
  Star,
  Trash2,
  Users,
  X,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { errMsg, pick, publicationsApi, setupsApi } from '@/api/endpoints';
import { GENERAL_PROGRAM_OPTIONS } from '@/lib/academic';
import { Link, useNavigate, useParams } from '@/lib/router';
import { Alert, Badge, Button, Card, EmptyState, Modal, PageHeader } from '@/components/Ui';
import { Flash, SkeletonCards, useFlash } from '@/components/Ux';
import SearchSelect from '@/components/SearchSelect';
import { useThemeTokens } from '@/styles/darkTheme';
import { usePullToRefresh } from '@/ScrollToTop';

const SORTS = [
  { key: 'rank', label: 'Top' },
  { key: 'popular', label: 'Most used' },
  { key: 'rated', label: 'Highest rated' },
  { key: 'recent', label: 'Newest' },
];

const extractCode = (raw) => {
  const s = String(raw || '').trim();
  if (!s) return '';
  const m = s.match(/\/shared\/([A-Za-z0-9_-]+)/i);
  return (m ? m[1] : s).trim();
};

const metaLine = (p) =>
  [p.collegeName || p.collegeId, p.branch, p.section && p.section !== 'None' && `Sec ${p.section}`, p.semesterLabel, p.academicYear]
    .filter(Boolean)
    .join(' · ');

export default function SharedSetups() {
  const { codeOrId } = useParams();
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const { colors, dark } = useThemeTokens();
  const [flashMsg, flash] = useFlash();

  const [tab, setTab] = useState('discover'); // 'discover' | 'mine'
  const [codeInput, setCodeInput] = useState('');
  const [codeBusy, setCodeBusy] = useState(false);

  // Filters
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [allColleges, setAllColleges] = useState(user?.campusMode === 'general');
  const [collegeId, setCollegeId] = useState('');
  const [branch, setBranch] = useState('');
  const [semesterLabel, setSemesterLabel] = useState('');
  const [sort, setSort] = useState('rank');
  const [showFilters, setShowFilters] = useState(false);

  const [facets, setFacets] = useState({ colleges: [], branches: [], semesters: [] });
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // My published setups
  const [mine, setMine] = useState([]);
  const [mineLoading, setMineLoading] = useState(false);
  const [mineBusyId, setMineBusyId] = useState(null);
  const [publishBusy, setPublishBusy] = useState(false);
  const [confirmId, setConfirmId] = useState(null);
  const [copiedKey, setCopiedKey] = useState('');

  // Preview & copy modal
  const [preview, setPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [copyBusy, setCopyBusy] = useState(false);
  const [copyNeedsArchive, setCopyNeedsArchive] = useState(false);
  const [rateBusy, setRateBusy] = useState(false);

  const reqRef = useRef(0);
  const copyTimerRef = useRef(null);

  useEffect(() => () => {
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
  }, []);

  const copyText = useCallback((key, value, label) => {
    if (!value) return;
    try {
      Clipboard?.setString?.(String(value));
    } catch {
      /* noop */
    }
    setCopiedKey(key);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopiedKey(''), 1800);
    flash(label ? `${label} copied!` : 'Copied to clipboard!');
  }, [flash]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q.trim()), 280);
    return () => clearTimeout(t);
  }, [q]);

  const loadFacets = useCallback(async () => {
    try {
      const f = await publicationsApi.facets();
      setFacets({
        colleges: f?.colleges || [],
        branches: f?.branches || [],
        semesters: f?.semesters || [],
      });
    } catch {
      /* optional */
    }
  }, []);

  const loadList = useCallback(async () => {
    const id = ++reqRef.current;
    setLoading(true);
    setError('');
    try {
      const params = { sort, limit: 30 };
      if (debouncedQ) params.q = debouncedQ;
      if (allColleges) params.allColleges = 'true';
      if (collegeId) params.collegeId = collegeId;
      if (branch) params.branch = branch;
      if (semesterLabel) params.semesterLabel = semesterLabel;

      const data = await publicationsApi.list(params);
      if (id !== reqRef.current) return;
      setItems(data?.publications || []);
      setTotal(data?.total ?? (data?.publications?.length || 0));
    } catch (e) {
      if (id !== reqRef.current) return;
      setError(errMsg(e, 'Could not load shared setups.'));
    } finally {
      if (id === reqRef.current) setLoading(false);
    }
  }, [sort, debouncedQ, allColleges, collegeId, branch, semesterLabel]);

  const loadMine = useCallback(async () => {
    setMineLoading(true);
    try {
      const list = await publicationsApi.mine();
      setMine(Array.isArray(list) ? list : []);
    } catch {
      setMine([]);
    } finally {
      setMineLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFacets();
  }, [loadFacets]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  useEffect(() => {
    if (tab === 'mine') loadMine();
  }, [tab, loadMine]);

  usePullToRefresh(tab === 'mine' ? loadMine : loadList);

  const openByCodeOrId = useCallback(async (raw) => {
    const code = extractCode(raw);
    if (!code) return;
    setCodeBusy(true);
    setPreviewLoading(true);
    setCopyNeedsArchive(false);
    setError('');
    try {
      const data = await publicationsApi.getByCode(code);
      setPreview(data);
    } catch (e) {
      setError(errMsg(e, 'No shared setup found for that code or link.'));
    } finally {
      setCodeBusy(false);
      setPreviewLoading(false);
    }
  }, []);

  useEffect(() => {
    if (codeOrId) openByCodeOrId(codeOrId);
  }, [codeOrId, openByCodeOrId]);

  const openById = async (id) => {
    setPreviewLoading(true);
    setCopyNeedsArchive(false);
    setError('');
    try {
      const data = await publicationsApi.get(id);
      setPreview(data);
    } catch (e) {
      setError(errMsg(e, 'Could not load setup preview.'));
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleCopySetup = async (pub, { archivePrevious = false } = {}) => {
    setCopyBusy(true);
    setCopyNeedsArchive(false);
    setError('');
    try {
      const res = await publicationsApi.copyByCode(pub.shareCode || pub._id, {
        archivePrevious,
        activate: true,
      });
      const created = pick(res, 'setup');
      const wasArchived = Boolean(res?.archivedPrevious || archivePrevious);
      if (created?._id && (!user?.activeSetupId || wasArchived || user?.campusMode === 'general')) {
        await setupsApi.activate(created._id).catch(() => {});
      }
      await refreshUser?.()?.catch(() => {});
      setPreview(null);
      flash(
        wasArchived
          ? 'Previous setup archived and new timetable copied & activated!'
          : 'Timetable copied and activated! It is yours to edit.'
      );
      if (created?._id) {
        navigate(`/setups/${created._id}`);
      } else {
        navigate('/setups');
      }
    } catch (e) {
      const msg = errMsg(e, 'Could not copy this setup.');
      if (e?.response?.status === 409 && /archive it first|already have an active setup/i.test(msg)) {
        setCopyNeedsArchive(true);
      }
      setError(msg);
    } finally {
      setCopyBusy(false);
    }
  };

  const handleRateCopy = async (stars) => {
    if (!preview?.myCopy?._id || rateBusy) return;
    setRateBusy(true);
    setError('');
    try {
      const res = await publicationsApi.rateCopy(preview.myCopy._id, stars);
      setPreview((prev) =>
        prev
          ? {
              ...prev,
              myCopy: { ...prev.myCopy, rating: stars },
              publication: prev.publication
                ? {
                    ...prev.publication,
                    ratingAverage: res?.ratingAverage ?? prev.publication.ratingAverage,
                    ratingCount: res?.ratingCount ?? prev.publication.ratingCount,
                  }
                : prev.publication,
            }
          : prev
      );
      loadList();
      flash(`Rated ${stars}/5`);
    } catch (e) {
      setError(errMsg(e, 'Could not save your rating.'));
    } finally {
      setRateBusy(false);
    }
  };

  const pasteAndOpen = useCallback(async () => {
    try {
      const raw = await Clipboard?.getString?.();
      const extracted = extractCode(raw);
      if (!extracted) {
        flash('Clipboard is empty or has no share code.');
        return;
      }
      setCodeInput(extracted);
      openByCodeOrId(extracted);
    } catch {
      flash('Could not read clipboard.');
    }
  }, [flash, openByCodeOrId]);

  const handlePublishActive = async () => {
    if (!user?.activeSetupId || publishBusy) return;
    setPublishBusy(true);
    setError('');
    try {
      const res = await publicationsApi.publish(user.activeSetupId, {});
      const createdPub = pick(res, 'publication') || res;
      await Promise.all([loadMine(), loadList()]);
      const code = createdPub?.shareCode;
      flash(code ? `Published! Share code: ${code}` : 'Setup published!');
    } catch (e) {
      setError(errMsg(e, 'Could not publish your active setup.'));
    } finally {
      setPublishBusy(false);
    }
  };

  const shareCodeNative = async (pub) => {
    const code = pub.shareCode || pub._id;
    const msg = `Join my timetable on BitAttend!\nShare code: ${code}\nLink: https://bitattend.vercel.app/shared/${code}`;
    try {
      await Share.share({ message: msg });
    } catch {
      copyText(`code:${pub._id}`, code, 'Share code');
    }
  };

  const handleRefreshMine = async (id) => {
    setMineBusyId(id);
    try {
      await publicationsApi.refresh(id);
      await loadMine();
      flash('Shared listing refreshed.');
    } catch (e) {
      setError(errMsg(e, 'Could not refresh listing.'));
    } finally {
      setMineBusyId(null);
    }
  };

  const handleUnpublishMine = async (id) => {
    if (confirmId !== id) {
      setConfirmId(id);
      return;
    }
    setMineBusyId(id);
    try {
      await publicationsApi.unpublish(id);
      setConfirmId(null);
      await loadMine();
      await loadList();
      flash('Listing unpublished.');
    } catch (e) {
      setError(errMsg(e, 'Could not unpublish listing.'));
    } finally {
      setMineBusyId(null);
    }
  };

  const collegeOptions = useMemo(
    () => [
      { value: '', label: 'All colleges', category: 'Filter' },
      ...(facets.colleges || []).map((c) => ({
        value: c._id || c.collegeId || c.name,
        label: `${c.name || c._id} (${c.count ?? 0})`,
        category: 'College',
      })),
    ],
    [facets.colleges]
  );

  const branchOptions = useMemo(() => {
    const seen = new Set(GENERAL_PROGRAM_OPTIONS.map((o) => o.value.toLowerCase()));
    const extra = (facets.branches || [])
      .filter((b) => {
        const key = String(b._id || b.name || '').toLowerCase();
        return key && !seen.has(key);
      })
      .map((b) => ({
        value: b._id || b.name,
        label: `${b._id || b.name} (${b.count ?? 0})`,
        category: 'Other',
      }));
    return [
      { value: '', label: 'All branches / degrees', category: 'Filter' },
      ...GENERAL_PROGRAM_OPTIONS,
      ...extra,
    ];
  }, [facets.branches]);

  const semesterOptions = useMemo(
    () => [
      { value: '', label: 'All semesters / years', category: 'Filter' },
      ...(facets.semesters || []).map((s) => ({
        value: s._id || s.name,
        label: `${s._id || s.name} (${s.count ?? 0})`,
        category: 'Term',
      })),
    ],
    [facets.semesters]
  );

  const pub = preview?.publication;
  const isOwn = pub && String(pub.publisherId) === String(user?._id);
  const snap = pub?.snapshot || {};
  const subjectsCount = snap.subjects?.length ?? pub?.subjectCount ?? 0;
  const rulesCount = snap.recurringRules?.length ?? pub?.ruleCount ?? 0;
  const eventsCount = snap.calendarEvents?.length ?? 0;

  return (
    <View style={st.page}>
      <PageHeader
        title="Shared setups"
        subtitle="Join a classmate's timetable by code or search"
      />

      <Flash message={flashMsg} />
      {error && !preview && !previewLoading ? <Alert type="error">{error}</Alert> : null}

      {/* Tabs: Discover vs My Published */}
      <View style={[st.tabTrack, { backgroundColor: colors.inset, borderColor: colors.line }]}>
        {[
          { key: 'discover', label: 'Discover & join' },
          { key: 'mine', label: 'My shared' },
        ].map((t) => {
          const on = tab === t.key;
          return (
            <Pressable
              key={t.key}
              onPress={() => {
                setError('');
                setTab(t.key);
              }}
              style={[
                st.tabBtn,
                on && { backgroundColor: dark ? '#F4F4F5' : colors.accent },
              ]}
            >
              <Text
                style={{
                  fontSize: 13,
                  fontWeight: '700',
                  color: on ? (dark ? '#111113' : '#FFFFFF') : colors.body,
                }}
              >
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {tab === 'discover' ? (
        <>
          {/* Join by Code / Link */}
          <Card style={st.card}>
            <Text style={{ fontSize: 13.5, fontWeight: '700', color: colors.ink }}>
              Join with a share code or link
            </Text>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <TextInput
                value={codeInput}
                onChangeText={setCodeInput}
                placeholder="Paste code (e.g. A1B2C3) or link…"
                placeholderTextColor={colors.muted}
                autoCapitalize="characters"
                autoCorrect={false}
                returnKeyType="go"
                onSubmitEditing={() => codeInput.trim() && !codeBusy && openByCodeOrId(codeInput)}
                style={[
                  st.input,
                  { flex: 1, backgroundColor: colors.inset, borderColor: colors.line, color: colors.ink },
                ]}
              />
              <Pressable
                onPress={pasteAndOpen}
                accessibilityLabel="Paste code from clipboard"
                style={[
                  st.filterBtn,
                  { backgroundColor: colors.inset, borderColor: colors.line },
                ]}
              >
                <ClipboardPaste size={16} color={colors.ink} />
              </Pressable>
              <Button
                disabled={!codeInput.trim() || codeBusy}
                loading={codeBusy}
                onPress={() => openByCodeOrId(codeInput)}
              >
                Open
              </Button>
            </View>
          </Card>

          {/* Search & Filters */}
          <Card style={st.card}>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <View style={[st.searchWrap, { flex: 1, backgroundColor: colors.inset, borderColor: colors.line }]}>
                <Search size={16} color={colors.muted} />
                <TextInput
                  value={q}
                  onChangeText={setQ}
                  placeholder="Search college, branch, subject…"
                  placeholderTextColor={colors.muted}
                  style={{ flex: 1, fontSize: 14, color: colors.ink, paddingVertical: 8 }}
                />
                {!!q && (
                  <Pressable onPress={() => setQ('')} hitSlop={8}>
                    <X size={15} color={colors.muted} />
                  </Pressable>
                )}
              </View>
              <Pressable
                onPress={() => setShowFilters((v) => !v)}
                style={[
                  st.filterBtn,
                  {
                    backgroundColor: showFilters ? colors.brandBg : colors.inset,
                    borderColor: showFilters ? colors.accent : colors.line,
                  },
                ]}
              >
                <Filter size={16} color={showFilters ? colors.accent : colors.ink} />
              </Pressable>
            </View>

            {/* Sort pills */}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {SORTS.map((s) => {
                const on = sort === s.key;
                return (
                  <Pressable
                    key={s.key}
                    onPress={() => setSort(s.key)}
                    style={[
                      st.pill,
                      {
                        backgroundColor: on ? colors.accent : colors.inset,
                        borderColor: on ? colors.accent : colors.line,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '600', color: on ? '#FFFFFF' : colors.body }}>
                      {s.label}
                    </Text>
                  </Pressable>
                );
              })}
              <Pressable
                onPress={() => setAllColleges((v) => !v)}
                style={[
                  st.pill,
                  {
                    backgroundColor: allColleges ? colors.brandBg : colors.inset,
                    borderColor: allColleges ? colors.accent : colors.line,
                  },
                ]}
              >
                <Globe size={12} color={allColleges ? colors.accent : colors.muted} />
                <Text style={{ fontSize: 12, fontWeight: '600', color: allColleges ? colors.accent : colors.body }}>
                  All colleges
                </Text>
              </Pressable>
            </View>

            {showFilters && (
              <View style={{ paddingTop: 4 }}>
                <SearchSelect
                  label="College"
                  value={collegeId}
                  onChange={(val) => {
                    setCollegeId(val);
                    if (val) setAllColleges(true);
                  }}
                  options={collegeOptions}
                  placeholder="All colleges"
                />
                <SearchSelect
                  label="Branch / Degree"
                  value={branch}
                  onChange={setBranch}
                  options={branchOptions}
                  placeholder="All branches / degrees"
                />
                <SearchSelect
                  label="Semester / Year"
                  value={semesterLabel}
                  onChange={setSemesterLabel}
                  options={semesterOptions}
                  placeholder="All semesters / years"
                />
              </View>
            )}
          </Card>

          <Text style={{ fontSize: 12.5, fontWeight: '600', color: colors.muted, paddingHorizontal: 4 }}>
            {loading ? 'Searching…' : `${total} shared setup${total === 1 ? '' : 's'}`}
          </Text>

          {loading ? (
            <SkeletonCards count={3} />
          ) : items.length === 0 ? (
            <EmptyState
              icon={Sparkles}
              title="No shared setups found"
              text="Try searching another college/branch or paste a classmate's share code above."
            />
          ) : (
            <View style={{ gap: 10 }}>
              {items.map((p) => {
                const isCodeCopied = copiedKey === `disc:${p._id}`;
                return (
                  <Card key={p._id} style={st.itemCard}>
                    <Pressable onPress={() => openById(p._id)}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 15.5, fontWeight: '700', color: colors.ink }} numberOfLines={2}>
                            {p.title || p.name}
                          </Text>
                          <Text style={{ fontSize: 12.5, color: colors.muted, marginTop: 2 }} numberOfLines={2}>
                            {metaLine(p)}
                          </Text>
                        </View>
                        {p.ratingCount > 0 && (
                          <Badge tone="amber">
                            <Star size={11} color="#F59E0B" fill="#F59E0B" /> {Number(p.ratingAverage || 0).toFixed(1)}
                          </Badge>
                        )}
                      </View>
                      {Array.isArray(p.subjectNames) && p.subjectNames.length > 0 && (
                        <Text style={{ fontSize: 12, color: colors.muted, marginTop: 6 }} numberOfLines={1}>
                          {p.subjectCount || p.subjectNames.length} subjects: {p.subjectNames.slice(0, 4).join(', ')}
                          {p.subjectNames.length > 4 ? ` +${p.subjectNames.length - 4}` : ''}
                        </Text>
                      )}
                    </Pressable>

                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10, alignItems: 'center', justifyContent: 'space-between' }}>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                        <Badge tone="neutral">
                          <Users size={11} color={colors.muted} /> {p.usedByCount || 0} copied
                        </Badge>
                        {p.shareCode && (
                          <Pressable
                            onPress={() => copyText(`disc:${p._id}`, p.shareCode, `Code ${p.shareCode}`)}
                            hitSlop={6}
                            accessibilityLabel={`Copy share code ${p.shareCode}`}
                          >
                            <Badge tone="brand">
                              {isCodeCopied ? <Check size={11} color={colors.accent} /> : <Copy size={11} color={colors.accent} />} {p.shareCode}
                            </Badge>
                          </Pressable>
                        )}
                      </View>
                      <Button size="sm" variant="glass" onPress={() => openById(p._id)}>
                        Preview &amp; copy
                      </Button>
                    </View>
                  </Card>
                );
              })}
            </View>
          )}
        </>
      ) : (
        <View style={{ gap: 10 }}>
          {user?.activeSetupId && !mine.some((p) => p.status === 'published' && String(p.sourceSetupId) === String(user.activeSetupId)) && (
            <Card style={st.card}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={{ fontSize: 14.5, fontWeight: '700', color: colors.ink }}>
                  Share your current active setup
                </Text>
                <Text style={{ fontSize: 12.5, color: colors.muted }}>
                  Publish your subjects and weekly timetable (never your attendance) to get a share code &amp; link.
                </Text>
              </View>
              <Button loading={publishBusy} onPress={handlePublishActive}>
                <Share2 size={14} color="#FFFFFF" /> Publish &amp; get code
              </Button>
            </Card>
          )}

          {mineLoading && mine.length === 0 ? (
            <SkeletonCards count={2} />
          ) : mine.length === 0 ? (
            <EmptyState
              icon={Share2}
              title="Nothing shared yet"
              text="Tap Publish & get code above, or open any setup → Settings → Publish & share."
            />
          ) : (
            <View style={{ gap: 10 }}>
              {mine.map((p) => {
                const busy = mineBusyId === p._id;
                const codeCopied = copiedKey === `code:${p._id}`;
                const linkCopied = copiedKey === `link:${p._id}`;
                const shareLink = `https://bitattend.vercel.app/shared/${p.shareCode || p._id}`;
                return (
                  <Card key={p._id} style={st.itemCard}>
                    <Text style={{ fontSize: 15.5, fontWeight: '700', color: colors.ink }}>{p.title || p.name}</Text>
                    <Text style={{ fontSize: 12.5, color: colors.muted, marginTop: 2 }}>{metaLine(p)}</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                      {p.shareCode && <Badge tone="brand">Code: {p.shareCode}</Badge>}
                      <Badge tone="neutral">{p.usedByCount || 0} copies</Badge>
                    </View>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
                      {p.shareCode && (
                        <Button
                          size="sm"
                          variant="glass"
                          onPress={() => copyText(`code:${p._id}`, p.shareCode, `Code ${p.shareCode}`)}
                        >
                          {codeCopied ? <Check size={14} color={colors.accent} /> : <Copy size={14} color={colors.ink} />}
                          {codeCopied ? 'Copied!' : p.shareCode}
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="glass"
                        onPress={() => copyText(`link:${p._id}`, shareLink, 'Share link')}
                      >
                        {linkCopied ? <Check size={14} color={colors.accent} /> : <Link2 size={14} color={colors.ink} />}
                        {linkCopied ? 'Copied!' : 'Copy link'}
                      </Button>
                      <Button size="sm" variant="glass" onPress={() => shareCodeNative(p)}>
                        <Share2 size={14} color={colors.ink} /> Share
                      </Button>
                      <Button size="sm" variant="glass" loading={busy} onPress={() => handleRefreshMine(p._id)}>
                        <RefreshCw size={14} color={colors.ink} /> Refresh
                      </Button>
                      <Button size="sm" variant="danger" loading={busy} onPress={() => handleUnpublishMine(p._id)}>
                        <Trash2 size={14} color="#FFFFFF" /> {confirmId === p._id ? 'Tap to confirm' : 'Unpublish'}
                      </Button>
                    </View>
                  </Card>
                );
              })}
            </View>
          )}
        </View>
      )}

      {/* Preview & 1-click Copy Modal */}
      <Modal
        open={Boolean(preview) || previewLoading}
        onClose={() => {
          if (copyBusy) return;
          setPreview(null);
          setError('');
          setCopyNeedsArchive(false);
        }}
        title={pub?.title || pub?.name || 'Shared setup'}
      >
        {previewLoading ? (
          <View style={{ paddingVertical: 28, alignItems: 'center', gap: 10 }}>
            <ActivityIndicator size="small" color={colors.accent} />
            <Text style={{ fontSize: 13.5, color: colors.muted }}>Loading setup preview…</Text>
          </View>
        ) : pub ? (
          <View style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <Text style={{ fontSize: 13, color: colors.muted, flex: 1 }}>{metaLine(pub)}</Text>
              {pub.shareCode && (
                <Pressable
                  onPress={() => copyText('preview-code', pub.shareCode, `Code ${pub.shareCode}`)}
                  hitSlop={6}
                >
                  <Badge tone="brand">
                    {copiedKey === 'preview-code' ? <Check size={11} color={colors.accent} /> : <Copy size={11} color={colors.accent} />} {pub.shareCode}
                  </Badge>
                </Pressable>
              )}
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Badge tone="neutral">
                <BookOpen size={12} color={colors.muted} /> {subjectsCount} subjects
              </Badge>
              <Badge tone="neutral">
                <CalendarClock size={12} color={colors.muted} /> {rulesCount} weekly classes
              </Badge>
              {eventsCount > 0 && <Badge tone="amber">{eventsCount} events / holidays</Badge>}
            </View>

            {Array.isArray(snap.subjects) && snap.subjects.length > 0 && (
              <Text style={{ fontSize: 12.5, color: colors.body }}>
                Subjects: {snap.subjects.slice(0, 6).map((s) => s.code || s.name).join(', ')}
                {snap.subjects.length > 6 ? ` +${snap.subjects.length - 6} more` : ''}
              </Text>
            )}

            {copyNeedsArchive ? (
              <Alert type="warning">
                You already have an active setup. Tap &quot;Archive previous &amp; Copy&quot; below to archive it and switch to this timetable in 1 tap.
              </Alert>
            ) : error ? (
              <Alert type="error">{error}</Alert>
            ) : null}

            {preview.myCopy ? (
              <View style={{ gap: 10 }}>
                <View style={[st.rateBox, { backgroundColor: colors.inset, borderColor: colors.line }]}>
                  <Text style={{ fontSize: 12.5, fontWeight: '600', color: colors.body }}>
                    {preview.myCopy.rating ? `Your rating: ${preview.myCopy.rating}/5` : 'Rate this setup'}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {[1, 2, 3, 4, 5].map((n) => {
                      const filled = (preview.myCopy.rating || 0) >= n;
                      return (
                        <Pressable key={n} disabled={rateBusy} onPress={() => handleRateCopy(n)} style={{ padding: 4 }}>
                          <Star size={18} color={filled ? '#F59E0B' : colors.muted} fill={filled ? '#F59E0B' : 'none'} />
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <Button
                  onPress={() => {
                    const id = preview.myCopy.localSetupId;
                    setPreview(null);
                    navigate(`/setups/${id}`);
                  }}
                >
                  <ExternalLink size={15} color="#FFFFFF" /> Open setup
                </Button>
              </View>
            ) : isOwn ? (
              <Text style={{ fontSize: 13, color: colors.muted }}>This is your own published setup.</Text>
            ) : (
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Button variant="glass" onPress={() => setPreview(null)} disabled={copyBusy} style={{ flex: 1 }}>
                  Cancel
                </Button>
                {copyNeedsArchive ? (
                  <Button
                    loading={copyBusy}
                    onPress={() => handleCopySetup(pub, { archivePrevious: true })}
                    style={{ flex: 2 }}
                  >
                    <Download size={15} color="#FFFFFF" /> Archive previous & Copy
                  </Button>
                ) : (
                  <Button
                    loading={copyBusy}
                    onPress={() => handleCopySetup(pub)}
                    style={{ flex: 2 }}
                  >
                    <Download size={15} color="#FFFFFF" /> Copy to my setups
                  </Button>
                )}
              </View>
            )}
          </View>
        ) : null}
      </Modal>
    </View>
  );
}

const st = StyleSheet.create({
  page: { width: '100%', maxWidth: 680, alignSelf: 'center', paddingHorizontal: 12, paddingTop: 8, paddingBottom: 28, gap: 12 },
  card: { padding: 14, gap: 10 },
  itemCard: { padding: 14 },
  tabTrack: { flexDirection: 'row', borderRadius: 14, borderWidth: 1, padding: 4, gap: 4 },
  tabBtn: { flex: 1, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  input: { height: 42, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, fontSize: 14 },
  searchWrap: { flexDirection: 'row', alignItems: 'center', borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, gap: 8 },
  filterBtn: { width: 42, height: 42, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, borderWidth: 1, paddingHorizontal: 11, paddingVertical: 6 },
  rateBox: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8 },
});
