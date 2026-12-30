import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  BookOpen,
  Building2,
  Check,
  Copy,
  Download,
  ExternalLink,
  Link2,
  RefreshCw,
  Search,
  Share2,
  SlidersHorizontal,
  Star,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { publicationsApi, setupsApi, errMsg, pick } from "../api/endpoints";
import { GENERAL_PROGRAM_OPTIONS, GENERAL_TERM_OPTIONS } from "../lib/academic";
import SearchSelect from "../components/SearchSelect";
import { Alert, Badge, Button, Card, PageHeader, cx } from "../components/Ui";
import { Flash, SkeletonCards, Tabs, useFlash } from "../components/Ux";

const extractCodeOrId = (input) => {
  const raw = String(input || "").trim();
  if (!raw) return "";
  try {
    if (/^https?:\/\//i.test(raw)) {
      const url = new URL(raw);
      const parts = url.pathname.split("/").filter(Boolean);
      return parts[parts.length - 1] || "";
    }
  } catch {
    /* not a full URL, treat as raw code or path */
  }
  const parts = raw.split("/").filter(Boolean);
  return parts[parts.length - 1] || raw;
};

const scopeLine = (p) =>
  [p.collegeName || p.collegeId, p.branch, p.section && `Sec ${p.section}`, p.semesterLabel, p.academicYear]
    .filter(Boolean)
    .join(" · ");

const FIELD =
  "w-full min-h-11 sm:min-h-10 rounded-xl bg-[color:var(--inset)] border border-[color:var(--line)] text-base sm:text-[13.5px] text-[color:var(--ink)] placeholder:text-[color:var(--muted)] focus:outline-none focus:ring-2 focus:ring-indigo-400";

const SharedSetups = () => {
  const { codeOrId } = useParams();
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [flashMsg, flash] = useFlash();

  const [tab, setTab] = useState("discover"); // "discover" | "mine"
  const [codeInput, setCodeInput] = useState("");
  const [codeBusy, setCodeBusy] = useState(false);

  // Search & facet filters
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [allColleges, setAllColleges] = useState(user?.campusMode === "general");
  const [collegeId, setCollegeId] = useState("");
  const [branch, setBranch] = useState("");
  const [semesterLabel, setSemesterLabel] = useState("");
  const [sort, setSort] = useState("rank");

  const [facets, setFacets] = useState({ colleges: [], branches: [], semesters: [] });
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // My published setups
  const [mine, setMine] = useState([]);
  const [mineLoading, setMineLoading] = useState(false);
  const [mineBusyId, setMineBusyId] = useState(null);

  // Preview & copy modal state
  const [preview, setPreview] = useState(null); // { publication, myCopy }
  const [previewLoading, setPreviewLoading] = useState(false);
  const [copyBusy, setCopyBusy] = useState(false);
  const [copyNeedsArchive, setCopyNeedsArchive] = useState(false);
  const [rateBusy, setRateBusy] = useState(false);
  const [copiedKey, setCopiedKey] = useState("");

  const [showFilters, setShowFilters] = useState(false); // phones only
  const [confirmId, setConfirmId] = useState(null); // unpublish needs a second tap
  const listRequest = useRef(0);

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
      /* optional facets */
    }
  }, []);

  const loadList = useCallback(async () => {
    const request = ++listRequest.current;
    setLoading(true);
    setError("");
    try {
      const params = {
        sort,
        limit: 24,
        ...(debouncedQ ? { q: debouncedQ } : {}),
        ...(allColleges ? { allColleges: "true" } : {}),
        ...(collegeId ? { collegeId, allColleges: "true" } : {}),
        ...(branch ? { branch } : {}),
        ...(semesterLabel ? { semesterLabel } : {}),
      };
      const data = await publicationsApi.list(params);
      if (request !== listRequest.current) return;
      setItems(data?.publications || []);
      setTotal(data?.total ?? 0);
    } catch (e) {
      if (request === listRequest.current) setError(errMsg(e, "Could not load shared setups"));
    } finally {
      if (request === listRequest.current) setLoading(false);
    }
  }, [debouncedQ, allColleges, collegeId, branch, semesterLabel, sort]);

  const loadMine = useCallback(async () => {
    setMineLoading(true);
    try {
      const list = await publicationsApi.mine();
      setMine(list);
    } catch (e) {
      setError(errMsg(e, "Could not load your shared setups"));
    } finally {
      setMineLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFacets();
  }, [loadFacets]);

  useEffect(() => {
    if (tab === "discover") loadList();
    else loadMine();
  }, [tab, loadList, loadMine]);

  const openByCodeOrId = useCallback(async (rawInput) => {
    const code = extractCodeOrId(rawInput);
    if (!code) return;
    setCodeBusy(true);
    setPreviewLoading(true);
    setCopyNeedsArchive(false);
    setError("");
    try {
      const data = await publicationsApi.getByCode(code);
      setPreview(data);
    } catch (e) {
      setError(errMsg(e, "No shared setup found for that code or link."));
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
    setError("");
    try {
      const data = await publicationsApi.get(id);
      setPreview(data);
    } catch (e) {
      setError(errMsg(e, "Could not load setup preview."));
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleCopySetup = async (pub, { archivePrevious = false } = {}) => {
    setCopyBusy(true);
    setCopyNeedsArchive(false);
    setError("");
    try {
      const res = await publicationsApi.copyByCode(pub.shareCode || pub._id, {
        archivePrevious,
        activate: true,
      });
      const created = pick(res, "setup");
      const wasArchived = Boolean(res?.archivedPrevious || archivePrevious);
      if (created?._id && (!user?.activeSetupId || wasArchived || user?.campusMode === "general")) {
        await setupsApi.activate(created._id).catch(() => {});
      }
      await refreshUser().catch(() => {});
      setPreview(null);
      flash(
        wasArchived
          ? "Previous setup archived and new timetable copied & activated!"
          : "Timetable copied and activated! It is yours to edit."
      );
      if (created?._id) {
        navigate(`/setups/${created._id}`);
      } else {
        navigate("/setups");
      }
    } catch (e) {
      const msg = errMsg(e, "Could not copy this setup.");
      if (e?.response?.status === 409 && /archive it first|already have an active setup/i.test(msg)) {
        setCopyNeedsArchive(true);
      }
      setError(msg);
    } finally {
      setCopyBusy(false);
    }
  };

  const copyText = async (key, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(""), 1800);
    } catch {
      flash("Copied: " + text);
    }
  };

  const handleRefreshMine = async (id) => {
    setMineBusyId(id);
    setError("");
    try {
      await publicationsApi.refresh(id);
      await loadMine();
      flash("Shared snapshot updated with your latest subjects and timetable.");
    } catch (e) {
      setError(errMsg(e, "Could not refresh listing."));
    } finally {
      setMineBusyId(null);
    }
  };

  const handleUnpublish = async (id) => {
    setMineBusyId(id);
    setError("");
    try {
      await publicationsApi.unpublish(id);
      await loadMine();
      flash("Listing unpublished.");
    } catch (e) {
      setError(errMsg(e, "Could not unpublish listing."));
    } finally {
      setMineBusyId(null);
    }
  };

  const [publishBusy, setPublishBusy] = useState(false);
  const handleRateCopy = async (stars) => {
    if (!preview?.myCopy?._id || rateBusy) return;
    setRateBusy(true);
    setError("");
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
      flash(`Rated ${stars} star${stars === 1 ? "" : "s"}!`);
    } catch (e) {
      setError(errMsg(e, "Could not save rating."));
    } finally {
      setRateBusy(false);
    }
  };

  const handlePublishActive = async () => {
    if (!user?.activeSetupId) return;
    setPublishBusy(true);
    setError("");
    try {
      await publicationsApi.publish(user.activeSetupId);
      await Promise.all([loadMine(), refreshUser().catch(() => {})]);
      flash("Published! Share your code or link below with classmates.");
    } catch (e) {
      setError(errMsg(e, "Could not publish your active setup."));
    } finally {
      setPublishBusy(false);
    }
  };

  const closePreview = useCallback(() => {
    setPreview(null);
    setError("");
    if (codeOrId) navigate("/shared", { replace: true });
  }, [codeOrId, navigate]);

  const modalOpen = Boolean(preview || previewLoading);
  useEffect(() => {
    if (!modalOpen) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => e.key === "Escape" && closePreview();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [modalOpen, closePreview]);

  const filterCount = [collegeId, branch, semesterLabel].filter(Boolean).length;
  const pub = preview?.publication;
  const isOwn = pub && String(pub.publisherId?._id || pub.publisherId) === String(user?._id);

  const resetFilters = () => {
    setQ("");
    setCollegeId("");
    setBranch("");
    setSemesterLabel("");
    setAllColleges(true);
  };

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 py-3 sm:py-5 pb-24 lg:pb-8 space-y-3 sm:space-y-4">
      <Link
        to="/setups"
        className="inline-flex items-center gap-1.5 py-1 text-[13px] font-semibold text-[color:var(--muted)] hover:text-[color:var(--ink)]"
      >
        <ArrowLeft className="w-4 h-4" /> Back to setups
      </Link>

      <PageHeader title="Shared Setups" subtitle="Join with a code, or find a classmate's timetable." />

      <Flash message={flashMsg} />
      {error && !modalOpen && <Alert type="error">{error}</Alert>}

      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
        <div className="lg:order-2 lg:w-96">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              openByCodeOrId(codeInput);
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1 min-w-0">
              <Link2 className="w-4 h-4 text-[color:var(--muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                aria-label="Share code or link"
                placeholder="Share code or link"
                autoCapitalize="none"
                autoCorrect="off"
                enterKeyHint="go"
                className={cx(FIELD, "pl-10 pr-3")}
              />
            </div>
            <Button type="submit" disabled={!codeInput.trim() || codeBusy} className="min-h-11 sm:min-h-10 shrink-0">
              {codeBusy ? "Finding..." : "Open Setup"}
            </Button>
          </form>
        </div>
        <div className="lg:order-1">
          <Tabs
            value={tab}
            onChange={(next) => {
              setError("");
              setTab(next);
            }}
            items={[
              { key: "discover", label: "Browse & Search", icon: Search },
              { key: "mine", label: "Published by Me", icon: Share2 },
            ]}
          />
        </div>
      </div>

      {tab === "discover" && (
        <div className="space-y-3">
          <div className="flex gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-[color:var(--muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    setDebouncedQ(q.trim());
                    e.currentTarget.blur();
                  }
                }}
                aria-label="Search shared setups"
                placeholder="Search setups or codes"
                enterKeyHint="search"
                className={cx(FIELD, "pl-10 pr-10 [&::-webkit-search-cancel-button]:hidden")}
              />
              {q && (
                <button
                  type="button"
                  onClick={() => setQ("")}
                  aria-label="Clear search"
                  className="absolute right-0 top-0 h-full w-10 flex items-center justify-center text-[color:var(--muted)] hover:text-[color:var(--ink)]"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <Button
              type="button"
              variant="glass"
              onClick={() => setShowFilters((v) => !v)}
              aria-expanded={showFilters}
              className="sm:!hidden min-h-11 shrink-0"
            >
              <SlidersHorizontal className="w-4 h-4" /> Filters{filterCount > 0 && ` (${filterCount})`}
            </Button>
          </div>

          <div className={cx("grid-cols-1 sm:grid sm:grid-cols-2 lg:grid-cols-4 gap-2 items-start", showFilters ? "grid" : "hidden")}>
            <select
              value={collegeId}
              onChange={(e) => {
                setCollegeId(e.target.value);
                if (e.target.value) setAllColleges(true);
              }}
              aria-label="Filter by college"
              className={cx(FIELD, "px-3")}
            >
              <option value="">{allColleges ? "All colleges" : `My college (${user?.college || "Default"})`}</option>
              {facets.colleges.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.count})
                </option>
              ))}
            </select>

            <SearchSelect
              value={branch}
              onChange={setBranch}
              options={[
                { value: "", label: "All degrees & branches" },
                ...GENERAL_PROGRAM_OPTIONS,
                ...facets.branches
                  .filter((b) => !GENERAL_PROGRAM_OPTIONS.some((o) => o.value.toLowerCase() === b.toLowerCase()))
                  .map((b) => ({ value: b, label: b })),
              ]}
              placeholder="All degrees & branches"
              searchPlaceholder="Type a degree or branch..."
            />

            <SearchSelect
              value={semesterLabel}
              onChange={setSemesterLabel}
              options={[
                { value: "", label: "All semesters / years" },
                ...GENERAL_TERM_OPTIONS,
                ...facets.semesters
                  .filter((t) => !GENERAL_TERM_OPTIONS.some((o) => o.value.toLowerCase() === t.toLowerCase()))
                  .map((t) => ({ value: t, label: t })),
              ]}
              placeholder="All semesters / years"
              searchPlaceholder="Type a semester or year..."
            />

            <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort by" className={cx(FIELD, "px-3")}>
              <option value="rank">Best match</option>
              <option value="popular">Most copied</option>
              <option value="new">Newest</option>
              <option value="rating">Highest rated</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[12.5px] text-[color:var(--muted)]">
            <label className="inline-flex items-center gap-2 py-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={allColleges || Boolean(collegeId)}
                onChange={(e) => {
                  setAllColleges(e.target.checked);
                  if (!e.target.checked) setCollegeId("");
                }}
                className="w-4 h-4 rounded border-[color:var(--line)] accent-[color:var(--accent)]"
              />
              Search all colleges
            </label>
            <div className="flex items-center gap-3">
              <span className="tabular-nums" aria-live="polite">{loading ? "Searching..." : `${total} found`}</span>
              {(q || filterCount > 0) && (
                <button type="button" onClick={resetFilters} className="py-1.5 font-semibold text-[color:var(--accent-soft)] hover:underline">
                  Reset
                </button>
              )}
            </div>
          </div>

          {loading ? (
            <SkeletonCards count={3} />
          ) : items.length === 0 ? (
            <Card className="p-8 text-center space-y-2">
              <p className="text-[15px] font-semibold text-[color:var(--ink)]">No shared setups found</p>
              <p className="text-[13px] text-[color:var(--muted)]">Try all colleges, fewer filters, or a classmate&apos;s share code.</p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 sm:gap-3">
              {items.map((p) => (
                <Card key={p._id} className="p-3.5 flex flex-col justify-between gap-2.5 min-w-0 hover:border-[color:var(--accent)] transition-colors">
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="min-w-0 break-words text-[14.5px] font-semibold text-[color:var(--ink)] leading-snug">{p.title}</h3>
                      {p.shareCode && (
                        <Badge tone="indigo" className="shrink-0 font-mono text-[11px]">{p.shareCode}</Badge>
                      )}
                    </div>
                    <p className="flex items-start gap-1.5 text-[12px] text-[color:var(--muted)]">
                      <Building2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span className="line-clamp-2">{scopeLine(p)}</span>
                    </p>
                    {p.description && <p className="text-[12.5px] text-[color:var(--body)] line-clamp-2">{p.description}</p>}
                    {Array.isArray(p.subjectNames) && p.subjectNames.length > 0 && (
                      <p className="text-[12px] text-[color:var(--muted)] truncate">
                        <BookOpen className="w-3.5 h-3.5 inline mr-1 -mt-0.5" />
                        {p.subjectCount} subjects: {p.subjectNames.slice(0, 4).join(", ")}
                        {p.subjectNames.length > 4 ? ` +${p.subjectNames.length - 4}` : ""}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[color:var(--line-soft)]">
                    <div className="flex items-center gap-3 text-[12px] text-[color:var(--muted)] tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" />
                        {p.usedByCount || 0} copies
                      </span>
                      {p.ratingCount > 0 && (
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-500">
                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                          {Number(p.ratingAverage || 0).toFixed(1)}
                          <span className="font-normal text-[color:var(--muted)]">({p.ratingCount})</span>
                        </span>
                      )}
                    </div>
                    <Button size="sm" variant="glass" className="min-h-10 sm:min-h-0" onClick={() => openById(p._id)}>
                      Preview &amp; copy
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "mine" && (
        <div className="space-y-3">
          {user?.activeSetupId && !mine.some((p) => p.status === "published" && String(p.sourceSetupId) === String(user.activeSetupId)) && (
            <Card className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[14.5px] font-semibold text-[color:var(--ink)]">Share your current active setup</p>
                <p className="text-[12.5px] text-[color:var(--muted)] mt-0.5">
                  Publish your subjects and weekly timetable (never your attendance) to get a share code and link.
                </p>
              </div>
              <Button size="sm" disabled={publishBusy} onClick={handlePublishActive} className="shrink-0">
                <Share2 className="w-4 h-4" />
                {publishBusy ? "Publishing..." : "Publish & Get Code"}
              </Button>
            </Card>
          )}

          {mineLoading && mine.length === 0 ? (
            <SkeletonCards count={2} />
          ) : mine.length === 0 ? (
            <Card className="p-8 text-center space-y-2">
              <p className="text-[15px] font-semibold text-[color:var(--ink)]">You haven&apos;t shared any setups yet</p>
              <p className="text-[13px] text-[color:var(--muted)]">
                Click <strong>Publish &amp; Get Code</strong> above, or open any setup and tap <strong>Share</strong>.
              </p>
              <Link to="/setups" className="inline-block pt-2 text-[13.5px] font-semibold text-[color:var(--accent-soft)] hover:underline">
                Go to my setups
              </Link>
            </Card>
          ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5 sm:gap-3 items-start">
            {mine.map((p) => {
              const link = `${window.location.origin}/shared/${p.shareCode || p._id}`;
              const busy = mineBusyId === p._id;
              const action = "min-h-10 sm:min-h-0 justify-center";
              return (
                <Card key={p._id} className="p-3.5 space-y-2.5 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="break-words text-[14.5px] font-semibold text-[color:var(--ink)]">{p.title}</h3>
                        <Badge tone={p.status === "published" ? "ok" : "muted"}>{p.status}</Badge>
                      </div>
                      <p className="text-[12px] text-[color:var(--muted)] mt-0.5">{scopeLine(p)}</p>
                    </div>
                    <span className="shrink-0 text-[12px] text-[color:var(--muted)] tabular-nums">{p.usedByCount || 0} copies</span>
                  </div>
                  {p.status === "published" && (
                    <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
                      {p.shareCode && (
                        <Button size="sm" variant="glass" className={action} onClick={() => copyText(`code:${p._id}`, p.shareCode)}>
                          {copiedKey === `code:${p._id}` ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          {p.shareCode}
                        </Button>
                      )}
                      <Button size="sm" variant="glass" className={action} onClick={() => copyText(`link:${p._id}`, link)}>
                        {copiedKey === `link:${p._id}` ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
                        Copy link
                      </Button>
                      <Button size="sm" variant="glass" className={action} disabled={busy} onClick={() => handleRefreshMine(p._id)}>
                        <RefreshCw className={cx("w-3.5 h-3.5", busy && "animate-spin")} /> Refresh
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        className={action}
                        disabled={busy}
                        onBlur={() => setConfirmId(null)}
                        onClick={(e) => {
                          if (confirmId !== p._id) {
                            e.currentTarget.focus(); // Safari doesn't focus buttons on tap
                            return setConfirmId(p._id);
                          }
                          setConfirmId(null);
                          handleUnpublish(p._id);
                        }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {confirmId === p._id ? "Tap to confirm" : "Unpublish"}
                      </Button>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
          )}
        </div>
      )}

      {/* Preview: bottom sheet on phones, centred dialog on larger screens */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/50 sm:p-4"
          onClick={(e) => e.target === e.currentTarget && closePreview()}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={pub?.title || "Shared setup"}
            className="w-full sm:max-w-lg max-h-[85dvh] flex flex-col rounded-t-2xl sm:rounded-2xl border border-[color:var(--line)] bg-[color:var(--surface)] backdrop-blur-2xl shadow-2xl"
          >
            {previewLoading ? (
              <p className="text-[14px] text-[color:var(--muted)] py-10 text-center">Loading shared setup...</p>
            ) : pub ? (
              <>
                <div className="flex items-start justify-between gap-3 p-4 pb-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="break-words text-[16px] font-bold text-[color:var(--ink)]">{pub.title}</h2>
                      {pub.shareCode && <Badge tone="indigo" className="font-mono">{pub.shareCode}</Badge>}
                    </div>
                    <p className="text-[12.5px] text-[color:var(--muted)] mt-0.5">{scopeLine(pub)}</p>
                  </div>
                  <button
                    type="button"
                    autoFocus
                    onClick={closePreview}
                    aria-label="Close preview"
                    className="shrink-0 w-10 h-10 flex items-center justify-center rounded-lg text-[color:var(--muted)] hover:bg-[color:var(--inset)]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="overflow-y-auto overscroll-contain px-4 pb-3 space-y-3">
                  {pub.description && <p className="text-[13px] text-[color:var(--body)]">{pub.description}</p>}
                  <p className="text-[12.5px] font-semibold text-[color:var(--ink)]">
                    Subjects ({pub.snapshot?.subjects?.length || pub.subjectCount || 0})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {(pub.snapshot?.subjects || []).map((sub, i) => (
                      <span
                        key={sub.code || sub.name || i}
                        className="px-2.5 py-1 rounded-lg bg-[color:var(--inset)] border border-[color:var(--line)] text-[12px] font-medium text-[color:var(--ink)]"
                      >
                        {sub.name}{sub.code ? ` (${sub.code})` : ""}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="p-4 pt-3 space-y-2 border-t border-[color:var(--line-soft)] pb-[max(1rem,env(safe-area-inset-bottom))]">
                  {copyNeedsArchive ? (
                    <Alert type="warning">
                      You already have an active setup for this term. Tap &ldquo;Archive previous &amp; Copy&rdquo; below to archive it and switch to this timetable in 1 click.
                    </Alert>
                  ) : error ? (
                    <Alert type="error">{error}</Alert>
                  ) : null}
                  {preview.myCopy ? (
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[color:var(--line)] bg-[color:var(--inset)] px-3 py-2">
                        <span className="text-[12.5px] font-medium text-[color:var(--body)]">
                          {preview.myCopy.rating ? `Your rating: ${preview.myCopy.rating}/5` : "Rate this setup"}
                        </span>
                        <div className="flex items-center gap-1" role="group" aria-label="Rate setup 1 to 5 stars">
                          {[1, 2, 3, 4, 5].map((n) => {
                            const filled = (preview.myCopy.rating || 0) >= n;
                            return (
                              <button
                                key={n}
                                type="button"
                                disabled={rateBusy}
                                onClick={() => handleRateCopy(n)}
                                aria-label={`Rate ${n} star${n === 1 ? "" : "s"}`}
                                className="p-1 rounded-lg hover:bg-[color:var(--surface)] disabled:opacity-50 transition-colors"
                              >
                                <Star
                                  className={cx(
                                    "w-4 h-4 transition-colors",
                                    filled ? "fill-amber-400 text-amber-400" : "text-[color:var(--muted)] hover:text-amber-400"
                                  )}
                                />
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-medium text-emerald-600">Already copied.</span>
                        <Link
                          to={`/setups/${preview.myCopy.localSetupId}`}
                          className="inline-flex items-center gap-1.5 min-h-11 px-4 rounded-xl bg-[color:var(--accent)] text-white text-[13.5px] font-semibold"
                        >
                          Open setup <ExternalLink className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </div>
                  ) : isOwn ? (
                    <p className="text-[13px] text-[color:var(--muted)]">This is your own published setup.</p>
                  ) : (
                    <div className="flex flex-wrap gap-2 sm:justify-end">
                      <Button variant="glass" className="flex-1 sm:flex-none min-h-11" onClick={closePreview}>
                        Cancel
                      </Button>
                      {copyNeedsArchive ? (
                        <Button
                          className="flex-[2] sm:flex-none min-h-11"
                          disabled={copyBusy}
                          onClick={() => handleCopySetup(pub, { archivePrevious: true })}
                        >
                          <Download className="w-4 h-4" />
                          {copyBusy ? "Replacing..." : "Archive previous & Copy"}
                        </Button>
                      ) : (
                        <Button className="flex-[2] sm:flex-none min-h-11" disabled={copyBusy} onClick={() => handleCopySetup(pub)}>
                          <Download className="w-4 h-4" />
                          {copyBusy ? "Copying..." : "Copy to my setups"}
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
};

export default SharedSetups;