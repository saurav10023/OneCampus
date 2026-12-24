import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, Compass, Search, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import {
  FEATURE_CATEGORIES,
  getAvailableFeatures,
  prefetchFeatureRoute,
  resolveFeatureTarget,
  searchFeatures,
} from "../lib/featureCatalog";
import { prefetchRoute } from "../lib/routeChunks";
import { Badge, Button, Card, PageHeader, cx } from "../components/Ui";

const FOCUS = "focus:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--ring)] focus-visible:ring-offset-1";

const toneBox = {
  brand: "bg-[color:var(--brand-bg)] border-[color:var(--brand-line)] text-[color:var(--accent-soft)]",
  violet: "bg-[color:var(--violet-bg)] border-[color:var(--violet-line)] text-[color:var(--violet-icon)]",
  info: "bg-[color:var(--info-bg)] border-[color:var(--info-line)] text-[color:var(--info-icon)]",
  green: "bg-[color:var(--ok-bg)] border-[color:var(--ok-line)] text-[color:var(--ok-icon)]",
  amber: "bg-[color:var(--warn-bg)] border-[color:var(--warn-line)] text-[color:var(--warn-icon)]",
  neutral: "bg-[color:var(--inset)] border-[color:var(--line)] text-[color:var(--body)]",
};

const Explore = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState("");

  const available = useMemo(() => getAvailableFeatures(user), [user]);
  const activeCat = searchParams.get("cat") || "all";

  const categories = useMemo(
    () =>
      FEATURE_CATEGORIES.map((cat) => ({
        ...cat,
        items: available.filter((f) => f.category === cat.id),
      })).filter((c) => c.items.length > 0),
    [available]
  );

  const filteredCategories = useMemo(() => {
    const matched = query.trim() ? searchFeatures(available, query) : available;
    const matchedIds = new Set(matched.map((m) => m.id));

    return categories
      .filter((cat) => activeCat === "all" || cat.id === activeCat)
      .map((cat) => ({
        ...cat,
        items: cat.items.filter((item) => matchedIds.has(item.id)),
      }))
      .filter((cat) => cat.items.length > 0);
  }, [categories, available, activeCat, query]);

  const totalVisible = useMemo(
    () => filteredCategories.reduce((sum, c) => sum + c.items.length, 0),
    [filteredCategories]
  );

  const setCategory = (id) => {
    const next = new URLSearchParams(searchParams);
    if (!id || id === "all") next.delete("cat");
    else next.set("cat", id);
    setSearchParams(next, { replace: true });
  };

  const openItem = async (item) => {
    if (busyId) return;
    setBusyId(item.id);
    try {
      const target = await resolveFeatureTarget(item, user);
      navigate(target);
    } finally {
      setBusyId("");
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-3 min-[380px]:px-3.5 sm:px-6 pt-5 pb-24 sm:py-8">
      <PageHeader
        title="All features"
        subtitle="Browse every BitAttend page, tab, and shortcut by category — click any tile to jump straight there."
        action={
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[color:var(--brand-bg)] border border-[color:var(--brand-line)] px-3 py-1 text-[12.5px] font-semibold text-[color:var(--brand-fg)] tabular-nums">
            <Compass className="w-4 h-4 text-[color:var(--accent-soft)]" aria-hidden="true" />
            {available.length} shortcuts
          </span>
        }
      />

      {/* Search + category filter bar */}
      <div className="space-y-3 mb-6">
        <div className="relative">
          <Search className="w-4 h-4 text-[color:var(--faint)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter features (e.g. planner, quiz, change group, add subject, ERP...)"
            aria-label="Filter features"
            className={cx(
              "w-full h-11 pl-10 pr-10 rounded-xl border border-[color:var(--line)] bg-[color:var(--surface)] text-[16px] sm:text-[14px] text-[color:var(--ink)] placeholder:text-[color:var(--faint)] hover:border-[color:var(--line-strong)] focus:border-[color:var(--ring)] focus:ring-2 focus:ring-[color:var(--accent-tint)]",
              "focus:outline-none"
            )}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear filter"
              className={cx("w-8 h-8 rounded-lg flex items-center justify-center text-[color:var(--muted)] hover:text-[color:var(--ink)] absolute right-2 top-1/2 -translate-y-1/2", FOCUS)}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label="Filter by category">
          <button
            type="button"
            onClick={() => setCategory("all")}
            aria-pressed={activeCat === "all"}
            className={cx(
              "shrink-0 h-9 px-3.5 rounded-full border text-[12.5px] font-semibold transition-colors",
              FOCUS,
              activeCat === "all"
                ? "bg-[color:var(--accent)] border-[color:var(--accent)] text-white"
                : "bg-[color:var(--surface)] border-[color:var(--line)] text-[color:var(--body)] hover:bg-[color:var(--inset)]"
            )}
          >
            All <span className="opacity-75 tabular-nums">({available.length})</span>
          </button>
          {categories.map((cat) => {
            const Icon = cat.icon;
            const on = activeCat === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(on ? "all" : cat.id)}
                aria-pressed={on}
                className={cx(
                  "shrink-0 inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border text-[12.5px] font-semibold transition-colors",
                  FOCUS,
                  on
                    ? "bg-[color:var(--accent)] border-[color:var(--accent)] text-white"
                    : "bg-[color:var(--surface)] border-[color:var(--line)] text-[color:var(--body)] hover:bg-[color:var(--inset)]"
                )}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{cat.label}</span>
                <span className="opacity-75 tabular-nums">({cat.items.length})</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Category-wise grid */}
      {totalVisible === 0 ? (
        <Card className="p-8 text-center space-y-3">
          <p className="text-[16px] font-semibold text-[color:var(--ink)]">No features match your filter</p>
          <p className="text-[13.5px] text-[color:var(--muted)]">Reset your search or pick another category.</p>
          <div className="flex justify-center gap-2">
            <Button
              variant="glass"
              size="sm"
              onClick={() => {
                setQuery("");
                setCategory("all");
              }}
            >
              Show all features
            </Button>
          </div>
        </Card>
      ) : (
        <div className="space-y-7 sm:space-y-9">
          {filteredCategories.map((cat) => {
            const CatIcon = cat.icon;
            return (
              <section key={cat.id} aria-labelledby={`cat-${cat.id}`} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className={cx("w-9 h-9 rounded-xl border flex items-center justify-center shrink-0", toneBox[cat.tone] || toneBox.neutral)}>
                      <CatIcon className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <h2 id={`cat-${cat.id}`} className="text-[17px] sm:text-[18px] font-bold text-[color:var(--ink)] leading-snug">
                        {cat.label}
                      </h2>
                      <p className="text-[12.5px] text-[color:var(--muted)] truncate">{cat.subtitle}</p>
                    </div>
                  </div>
                  <Badge tone={cat.tone} className="tabular-nums">
                    {cat.items.length} item{cat.items.length === 1 ? "" : "s"}
                  </Badge>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
                  {cat.items.map((item) => {
                    const ItemIcon = item.icon;
                    const busy = busyId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={Boolean(busyId)}
                        onMouseEnter={() => prefetchFeatureRoute(item, prefetchRoute)}
                        onFocus={() => prefetchFeatureRoute(item, prefetchRoute)}
                        onClick={() => openItem(item)}
                        className={cx(
                          "group text-left rounded-[20px] bg-[color:var(--surface)] border border-[color:var(--line)] sh-card p-4 flex flex-col justify-between gap-3 transition-all hover:border-[color:var(--line-strong)] hover:bg-[color:var(--raised)] active:scale-[0.99]",
                          FOCUS
                        )}
                      >
                        <div className="flex items-start gap-3 min-w-0 w-full">
                          <span className={cx("w-10 h-10 rounded-xl border flex items-center justify-center shrink-0", toneBox[cat.tone] || toneBox.neutral)}>
                            <ItemIcon className="w-[18px] h-[18px]" aria-hidden="true" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <h3 className="text-[14.5px] font-semibold text-[color:var(--ink)] leading-snug group-hover:text-[color:var(--accent-soft)] transition-colors">
                              {item.title}
                            </h3>
                            <p className="text-[12.5px] text-[color:var(--muted)] mt-1 leading-relaxed">
                              {item.description}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[color:var(--line-soft)] w-full">
                          <span className="text-[11.5px] font-medium text-[color:var(--muted)] truncate">
                            {item.location}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[color:var(--accent-soft)] shrink-0">
                            {busy ? "Opening..." : "Open"}
                            <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default Explore;
