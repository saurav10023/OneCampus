import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Clock, Compass, CornerDownLeft, Search, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import {
  FEATURE_CATEGORIES,
  getAvailableFeatures,
  prefetchFeatureRoute,
  resolveFeatureTarget,
  searchFeatures,
} from "../lib/featureCatalog";
import { prefetchRoute } from "../lib/routeChunks";
import { Badge, cx } from "./Ui";

const RECENT_KEY = "ba_quick_search_recent";
const MAX_RECENT = 4;
const FOCUS = "focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ring)] focus-visible:ring-offset-1";

const readRecent = () => {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const pushRecent = (id) => {
  try {
    const next = [id, ...readRecent().filter((x) => x !== id)].slice(0, MAX_RECENT);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    /* ignore storage errors */
  }
};

const catMap = Object.fromEntries(FEATURE_CATEGORIES.map((c) => [c.id, c]));

const QuickSearchModal = ({ open, onClose }) => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const [recentIds, setRecentIds] = useState([]);
  const [navBusy, setNavBusy] = useState("");

  const inputRef = useRef(null);
  const listRef = useRef(null);

  const available = useMemo(() => getAvailableFeatures(user), [user]);

  const recentItems = useMemo(
    () => recentIds.map((id) => available.find((f) => f.id === id)).filter(Boolean),
    [recentIds, available]
  );

  const popularItems = useMemo(
    () => available.filter((f) => f.popular && !recentIds.includes(f.id)).slice(0, 6),
    [available, recentIds]
  );

  const trimmed = query.trim();
  const suggestions = useMemo(() => {
    if (!trimmed) return [...recentItems, ...popularItems];
    return searchFeatures(available, trimmed).slice(0, 12);
  }, [trimmed, available, recentItems, popularItems]);

  useEffect(() => {
    if (!open) return undefined;
    setRecentIds(readRecent());
    setQuery("");
    setActiveIdx(0);
    setNavBusy("");

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const t = window.setTimeout(() => inputRef.current?.focus(), 20);
    const onPop = () => onClose();
    window.addEventListener("popstate", onPop);

    return () => {
      window.clearTimeout(t);
      window.removeEventListener("popstate", onPop);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  useEffect(() => {
    setActiveIdx(0);
  }, [trimmed]);

  useEffect(() => {
    if (!open || !suggestions[activeIdx]) return;
    const active = suggestions[activeIdx];
    prefetchFeatureRoute(active, prefetchRoute);
    const el = listRef.current?.querySelector(`[data-idx="${activeIdx}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [open, activeIdx, suggestions]);

  const openFeature = useCallback(
    async (item) => {
      if (!item || navBusy) return;
      setNavBusy(item.id);
      try {
        const target = await resolveFeatureTarget(item, user);
        pushRecent(item.id);
        onClose();
        navigate(target);
      } finally {
        setNavBusy("");
      }
    },
    [navBusy, user, onClose, navigate]
  );

  const openExplore = useCallback(
    (categoryId = "") => {
      onClose();
      navigate(categoryId ? `/explore?cat=${encodeURIComponent(categoryId)}` : "/explore");
    },
    [onClose, navigate]
  );

  const onKeyDown = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
      return;
    }
    if (!suggestions.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => (i + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => (i - 1 + suggestions.length) % suggestions.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      openFeature(suggestions[activeIdx] || suggestions[0]);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-start justify-center p-2.5 pt-[max(12px,env(safe-area-inset-top))] sm:p-4 sm:pt-[10vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Search features and pages"
      onKeyDown={onKeyDown}
    >
      <div
        className="fixed inset-0 bg-[color:var(--overlay)] backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative w-full max-w-2xl rounded-[24px] bg-[color:var(--surface)] dark:bg-[#0D111A] border border-[color:var(--line)] dark:border-white/15 sh-pop overflow-hidden flex flex-col max-h-[86dvh] sm:max-h-[78vh]">
        {/* Search input header */}
        <div className="flex items-center gap-2.5 px-3.5 sm:px-4 h-14 border-b border-[color:var(--line-soft)] shrink-0">
          <Search className="w-[18px] h-[18px] text-[color:var(--accent-soft)] shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search pages, add quiz, planner, change group..."
            aria-label="Search features"
            autoComplete="off"
            spellCheck="false"
            className="flex-1 min-w-0 bg-transparent text-[16px] sm:text-[14.5px] text-[color:var(--ink)] placeholder:text-[color:var(--faint)] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className={cx("w-8 h-8 rounded-lg flex items-center justify-center text-[color:var(--muted)] hover:bg-[color:var(--inset)] hover:text-[color:var(--ink)]", FOCUS)}
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className={cx("h-8 px-2.5 rounded-lg border border-[color:var(--line)] bg-[color:var(--inset)] text-[12px] font-semibold text-[color:var(--muted)] hover:text-[color:var(--ink)]", FOCUS)}
          >
            Esc
          </button>
        </div>

        {/* Results & shortcuts */}
        <div ref={listRef} className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2.5 sm:p-3 space-y-3">
          {!trimmed && (
            <div className="space-y-1.5 px-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[color:var(--muted)]">
                Browse by category
              </p>
              <div className="flex flex-wrap gap-1.5">
                {FEATURE_CATEGORIES.filter((c) => available.some((f) => f.category === c.id)).map((c) => {
                  const Icon = c.icon;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => openExplore(c.id)}
                      className={cx(
                        "inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full border border-[color:var(--line)] bg-[color:var(--surface)] text-[12px] font-medium text-[color:var(--ink)] hover:bg-[color:var(--inset)] hover:border-[color:var(--line-strong)] transition-colors",
                        FOCUS
                      )}
                    >
                      <Icon className="w-3.5 h-3.5 text-[color:var(--accent-soft)] shrink-0" aria-hidden="true" />
                      <span>{c.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {suggestions.length === 0 ? (
            <div className="rounded-2xl bg-[color:var(--inset)] border border-[color:var(--line-soft)] px-4 py-8 text-center space-y-2.5">
              <p className="text-[14px] font-semibold text-[color:var(--ink)]">
                No matching feature for “{trimmed}”
              </p>
              <p className="text-[12.5px] text-[color:var(--muted)]">
                Try searching for attendance, planner, quiz, subject, groups, or browse the full directory.
              </p>
              <button
                type="button"
                onClick={() => openExplore()}
                className={cx(
                  "inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-[color:var(--accent)] text-white text-[13px] font-semibold hover:bg-[color:var(--accent-hover)]",
                  FOCUS
                )}
              >
                <Compass className="w-4 h-4" aria-hidden="true" />
                Open all features
              </button>
            </div>
          ) : (
            <div className="space-y-1">
              <div className="flex items-center justify-between px-1.5 pb-0.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[color:var(--muted)]">
                  {trimmed ? `Matches (${suggestions.length})` : recentItems.length ? "Recent & popular" : "Popular shortcuts"}
                </p>
              </div>
              <ul role="listbox" aria-label="Feature suggestions" className="space-y-1">
                {suggestions.map((item, idx) => {
                  const Icon = item.icon;
                  const cat = catMap[item.category];
                  const active = idx === activeIdx;
                  const isRecent = !trimmed && recentIds.includes(item.id);
                  const busy = navBusy === item.id;

                  return (
                    <li key={item.id} data-idx={idx} role="option" aria-selected={active}>
                      <button
                        type="button"
                        disabled={Boolean(navBusy)}
                        onMouseEnter={() => {
                          setActiveIdx(idx);
                          prefetchFeatureRoute(item, prefetchRoute);
                        }}
                        onClick={() => openFeature(item)}
                        className={cx(
                          "w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl text-left transition-colors border",
                          FOCUS,
                          active
                            ? "bg-[color:var(--brand-bg)] border-[color:var(--brand-line)]"
                            : "border-transparent hover:bg-[color:var(--inset)]"
                        )}
                      >
                        <span
                          className={cx(
                            "w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border",
                            active
                              ? "bg-[color:var(--surface)] border-[color:var(--brand-line)] text-[color:var(--accent-soft)]"
                              : "bg-[color:var(--inset)] border-[color:var(--line-soft)] text-[color:var(--body)]"
                          )}
                        >
                          <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
                        </span>

                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[14px] font-semibold text-[color:var(--ink)] truncate">
                              {item.title}
                            </span>
                            {isRecent && (
                              <span className="inline-flex items-center gap-0.5 text-[10.5px] font-medium text-[color:var(--muted)]">
                                <Clock className="w-3 h-3" aria-hidden="true" /> Recent
                              </span>
                            )}
                          </span>
                          <span className="block text-[12px] text-[color:var(--muted)] truncate mt-0.5">
                            {item.description}
                          </span>
                          <span className="mt-1 flex flex-wrap items-center gap-1.5">
                            {cat && <Badge tone={cat.tone}>{cat.label}</Badge>}
                            <span className="text-[11px] font-medium text-[color:var(--muted)] truncate">
                              {item.location}
                            </span>
                          </span>
                        </span>

                        <span className="shrink-0 text-[color:var(--accent-soft)]">
                          {busy ? (
                            <span className="inline-block w-4 h-4 rounded-full border-2 border-current/25 border-t-current animate-spin" />
                          ) : (
                            <ArrowRight className={cx("w-4 h-4 transition-transform", active && "translate-x-0.5")} aria-hidden="true" />
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 border-t border-[color:var(--line-soft)] bg-[color:var(--inset)]/70 px-3.5 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="hidden sm:flex items-center gap-3 text-[11.5px] text-[color:var(--muted)]">
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-[color:var(--surface)] border border-[color:var(--line)] font-sans text-[10.5px]">↑↓</kbd>
              Navigate
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="inline-flex items-center px-1.5 py-0.5 rounded bg-[color:var(--surface)] border border-[color:var(--line)] font-sans text-[10.5px]">
                <CornerDownLeft className="w-3 h-3" aria-hidden="true" />
              </kbd>
              Go
            </span>
          </div>

          <button
            type="button"
            onClick={() => openExplore()}
            className={cx(
              "ml-auto inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-[color:var(--surface)] border border-[color:var(--line)] text-[12.5px] font-semibold text-[color:var(--accent-soft)] hover:bg-[color:var(--hover)] hover:border-[color:var(--line-strong)] transition-colors w-full sm:w-auto justify-center",
              FOCUS
            )}
          >
            <Compass className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Browse all features in category grid</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default QuickSearchModal;
