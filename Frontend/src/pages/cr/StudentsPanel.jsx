import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, Clock, RefreshCw, Search, Users, X } from "lucide-react";
import { officialSchedulesApi, errMsg } from "../../api/endpoints";
import { Alert, Badge, Button, Card, EmptyState, PageSpinner, cx, fmtDate } from "../../components/Ui";

const FOCUS = "focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ring)] focus-visible:ring-offset-1";

const selectCls =
  "h-10 min-w-0 rounded-xl border border-[color:var(--line)] bg-[color:var(--surface)] px-3 text-[16px] sm:text-[13.5px] text-[color:var(--ink)] outline-none transition-colors " +
  "hover:border-[color:var(--line-strong)] focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/25";

const SORTS = [
  { key: "roll", label: "Roll number" },
  { key: "name", label: "Name (A–Z)" },
  { key: "recent", label: "Recently joined" },
];

const compareRoll = (a, b) => {
  const ra = (a.student?.rollNo || "").trim();
  const rb = (b.student?.rollNo || "").trim();
  if (ra && rb) return ra.localeCompare(rb, undefined, { numeric: true, sensitivity: "base" });
  if (ra) return -1;
  if (rb) return 1;
  return (a.student?.fullName || "").localeCompare(b.student?.fullName || "");
};

const StatTile = ({ label, value, tone = "neutral", icon }) => {
  const iconCls = {
    neutral: "text-[color:var(--muted)]",
    green: "text-[color:var(--ok-icon)]",
    amber: "text-[color:var(--warn-icon)]",
  }[tone];
  return (
    <div className="rounded-xl bg-[color:var(--inset)] px-2.5 sm:px-3 py-2.5 min-w-0">
      <p className="flex items-center gap-1.5 text-[11.5px] sm:text-[12px] text-[color:var(--muted)]">
        <span className={cx("shrink-0", iconCls)} aria-hidden="true">{icon}</span>
        <span className="truncate">{label}</span>
      </p>
      <p className="mt-0.5 text-[18px] font-semibold text-[color:var(--ink)] tabular-nums leading-tight">{value}</p>
    </div>
  );
};

const StudentsPanel = ({ schedule, scheduleId, version, onCountLoaded }) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const reqIdRef = useRef(0);

  const [q, setQ] = useState("");
  const [groupFilter, setGroupFilter] = useState("all");
  const [syncFilter, setSyncFilter] = useState("all");
  const [sort, setSort] = useState("roll");

  const load = useCallback(
    async (isRefresh = false) => {
      if (!scheduleId) return;
      const reqId = ++reqIdRef.current;
      if (isRefresh) setRefreshing(true);
      try {
        const res = await officialSchedulesApi.students(scheduleId);
        if (reqId !== reqIdRef.current) return;
        setData(res);
        setError("");
        if (typeof res?.count === "number") onCountLoaded?.(res.count);
      } catch (e) {
        if (reqId !== reqIdRef.current) return;
        setError(errMsg(e, "Could not load joined students"));
      } finally {
        if (reqId === reqIdRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [scheduleId, onCountLoaded]
  );

  useEffect(() => {
    load(false);
  }, [load, version]);

  const students = useMemo(() => (Array.isArray(data?.students) ? data.students : []), [data]);
  const groups = useMemo(
    () => (Array.isArray(data?.schedule?.groups) ? data.schedule.groups : Array.isArray(schedule?.groups) ? schedule.groups : []),
    [data, schedule]
  );
  const summary = data?.summary || { total: students.length, upToDate: 0, behind: 0, byGroup: {} };
  const latestRevision = data?.schedule?.contentRevision ?? schedule?.contentRevision ?? 0;
  const archived = (data?.schedule?.status || schedule?.status) === "archived";
  const isDraft = (data?.schedule?.status || schedule?.status) === "draft";

  const noGroupCount = useMemo(
    () => students.filter((s) => !Array.isArray(s.groups) || s.groups.length === 0).length,
    [students]
  );

  const view = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const filtered = students.filter((item) => {
      if (groupFilter === "none" && item.groups?.length > 0) return false;
      if (groupFilter !== "all" && groupFilter !== "none" && !item.groups?.some((g) => g.key === groupFilter)) return false;
      if (!archived) {
        if (syncFilter === "synced" && !item.inSync) return false;
        if (syncFilter === "behind" && item.inSync) return false;
      }
      if (needle) {
        const st = item.student || {};
        const hay = [st.fullName, st.username, st.rollNo, st.branch, st.section, item.setupName]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });

    const sorters = {
      roll: compareRoll,
      name: (a, b) => (a.student?.fullName || "").localeCompare(b.student?.fullName || ""),
      recent: (a, b) => new Date(b.joinedAt || 0) - new Date(a.joinedAt || 0),
    };
    return [...filtered].sort(sorters[sort] || compareRoll);
  }, [students, q, groupFilter, syncFilter, sort, archived]);

  const filtersActive = Boolean(q.trim() || groupFilter !== "all" || (!archived && syncFilter !== "all"));
  const clearFilters = () => {
    setQ("");
    setGroupFilter("all");
    setSyncFilter("all");
  };

  if (loading) return <PageSpinner compact message="Loading joined students..." />;

  return (
    <div className="@container space-y-3.5 sm:space-y-4 min-w-0">
      <Alert type="error">{error}</Alert>

      {/* summary tiles */}
      <div className="flex flex-wrap items-stretch justify-between gap-2.5">
        <div className={cx("grid flex-1 min-w-[240px] gap-2", archived ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-3")}>
          <StatTile icon={<Users className="w-3.5 h-3.5" />} label={archived ? "Were following" : "Joined"} value={summary.total} />
          {!archived && (
            <>
              <StatTile icon={<CheckCircle2 className="w-3.5 h-3.5" />} label="Up to date" value={summary.upToDate} tone="green" />
              <StatTile
                icon={<Clock className="w-3.5 h-3.5" />}
                label="Needs sync"
                value={summary.behind}
                tone={summary.behind > 0 ? "amber" : "neutral"}
              />
            </>
          )}
        </div>
        <Button
          variant="glass"
          size="sm"
          onClick={() => load(true)}
          disabled={refreshing}
          className="h-auto min-h-10 shrink-0 px-3"
          aria-label="Refresh students"
        >
          <RefreshCw className={cx("w-4 h-4", refreshing && "animate-spin motion-reduce:animate-none")} aria-hidden="true" />
          <span className="hidden sm:inline">Refresh</span>
        </Button>
      </div>

      {/* group quick filter pills */}
      {students.length > 0 && groups.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by group">
          <button
            type="button"
            onClick={() => setGroupFilter("all")}
            aria-pressed={groupFilter === "all"}
            className={cx(
              "h-8 px-3 rounded-full text-[12px] font-semibold border transition-colors",
              FOCUS,
              groupFilter === "all"
                ? "bg-[#4F46E5] border-[#4F46E5] text-white"
                : "bg-[color:var(--surface)] border-[color:var(--line)] text-[color:var(--body)] hover:bg-[color:var(--inset)]"
            )}
          >
            All <span className="opacity-75 tabular-nums">({students.length})</span>
          </button>
          {groups.map((g) => {
            const count = summary.byGroup?.[g.key] ?? 0;
            const active = groupFilter === g.key;
            return (
              <button
                key={g.key}
                type="button"
                onClick={() => setGroupFilter(active ? "all" : g.key)}
                aria-pressed={active}
                className={cx(
                  "h-8 px-3 rounded-full text-[12px] font-semibold border transition-colors",
                  FOCUS,
                  active
                    ? "bg-[#4F46E5] border-[#4F46E5] text-white"
                    : "bg-[color:var(--surface)] border-[color:var(--line)] text-[color:var(--body)] hover:bg-[color:var(--inset)]"
                )}
              >
                {g.label || g.key} <span className="opacity-75 tabular-nums">({count})</span>
              </button>
            );
          })}
          {noGroupCount > 0 && (
            <button
              type="button"
              onClick={() => setGroupFilter(groupFilter === "none" ? "all" : "none")}
              aria-pressed={groupFilter === "none"}
              className={cx(
                "h-8 px-3 rounded-full text-[12px] font-semibold border transition-colors",
                FOCUS,
                groupFilter === "none"
                  ? "bg-[#4F46E5] border-[#4F46E5] text-white"
                  : "bg-[color:var(--surface)] border-[color:var(--line)] text-[color:var(--muted)] hover:bg-[color:var(--inset)]"
              )}
            >
              No group <span className="opacity-75 tabular-nums">({noGroupCount})</span>
            </button>
          )}
        </div>
      )}

      {/* search + sort + status filter */}
      {students.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative flex-1 min-w-[200px]">
            <span className="sr-only">Search joined students</span>
            <Search className="w-4 h-4 text-[color:var(--faint)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search name, username or roll no"
              className={cx(selectCls, "w-full pl-9 placeholder:text-[color:var(--faint)]")}
            />
          </label>
          {!archived && (
            <select value={syncFilter} onChange={(e) => setSyncFilter(e.target.value)} className={selectCls} aria-label="Filter by sync status">
              <option value="all">All sync statuses</option>
              <option value="synced">Up to date</option>
              <option value="behind">Needs sync</option>
            </select>
          )}
          <select value={sort} onChange={(e) => setSort(e.target.value)} className={selectCls} aria-label="Sort students">
            {SORTS.map((s) => (
              <option key={s.key} value={s.key}>Sort: {s.label}</option>
            ))}
          </select>
        </div>
      )}

      {filtersActive && students.length > 0 && (
        <div className="flex items-center justify-between gap-2 px-1 text-[12.5px] text-[color:var(--muted)]" aria-live="polite">
          <span className="tabular-nums">
            Showing {view.length} of {students.length} student{students.length === 1 ? "" : "s"}
          </span>
          <button type="button" onClick={clearFilters} className={cx("inline-flex items-center gap-1 rounded font-medium text-[color:var(--accent-soft)] hover:underline", FOCUS)}>
            <X className="w-3 h-3" aria-hidden="true" />Clear filters
          </button>
        </div>
      )}

      {students.length === 0 ? (
        <EmptyState
          icon={Users}
          title={isDraft ? "Schedule is still a draft" : archived ? "No students recorded" : "No students have joined yet"}
          text={
            isDraft
              ? "Publish this schedule when your subjects and timetable are ready so students in your class can join."
              : archived
                ? "No active student setups were attached to this schedule when it was archived."
                : "Students matching this branch, section and semester can connect to this official schedule from their setup."
          }
        />
      ) : view.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[color:var(--line-strong)] px-4 py-7 text-center space-y-2">
          <p className="text-[13.5px] text-[color:var(--muted)]">No students match these filters.</p>
          <Button size="sm" variant="glass" onClick={clearFilters}>Clear filters</Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 @xl:grid-cols-2 gap-2.5 sm:gap-3">
          {view.map((item) => {
            const st = item.student || {};
            const name = st.fullName || st.username || "Student";
            return (
              <Card key={item.setupId} className="p-3.5 sm:p-4 flex items-start gap-3 min-w-0">
                {typeof st.avatar === "string" && st.avatar ? (
                  <img src={st.avatar} alt="" className="w-10 h-10 rounded-full object-cover shrink-0 border border-[color:var(--line)]" />
                ) : (
                  <span
                    aria-hidden="true"
                    className="w-10 h-10 rounded-full bg-[color:var(--brand-bg)] border border-[color:var(--brand-line)] text-[color:var(--brand-fg)] text-[14px] font-bold flex items-center justify-center uppercase shrink-0"
                  >
                    {name.charAt(0)}
                  </span>
                )}

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
                    <div className="min-w-0">
                      <p className="text-[14.5px] font-semibold text-[color:var(--ink)] truncate">{name}</p>
                      <p className="text-[12px] text-[color:var(--muted)] truncate tabular-nums">
                        @{st.username}
                        {st.rollNo ? ` · ${st.rollNo}` : ""}
                      </p>
                    </div>
                    <div className="shrink-0">
                      {archived ? (
                        <Badge>Archived</Badge>
                      ) : item.inSync ? (
                        <Badge tone="green">Up to date</Badge>
                      ) : (
                        <Badge tone="amber">
                          {item.pendingUpdates > 0
                            ? `${item.pendingUpdates} pending`
                            : `Rev ${item.lastSyncedContentRevision}/${latestRevision}`}
                        </Badge>
                      )}
                    </div>
                  </div>

                  {item.groups?.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {item.groups.map((g) => (
                        <Badge key={g.key} tone="brand">{g.label}</Badge>
                      ))}
                    </div>
                  )}

                  <p className="text-[11.5px] text-[color:var(--muted)] mt-2 truncate tabular-nums">
                    {[
                      item.joinedAt && `Joined ${fmtDate(item.joinedAt)}`,
                      item.setupName && `Setup: ${item.setupName}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default StudentsPanel;
