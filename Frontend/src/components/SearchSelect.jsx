import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { cx } from "./Ui";

const LIMIT = 50;

const clean = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// Lower score = better match. -1 = no match.
const score = (option, q) => {
  const label = clean(option.label);
  const value = clean(option.value);
  const words = label.split(" ");
  const initials = words
    .filter((w) => !["of", "and", "the"].includes(w))
    .map((w) => w[0])
    .join("");
  if (label === q || value === q) return 0;
  if (value.startsWith(q)) return 1;
  if (label.startsWith(q)) return 2;
  if (initials.startsWith(q)) return 3;
  if (words.some((w) => w.startsWith(q))) return 4;
  if (label.includes(q)) return 5;
  if (q.split(" ").every((t) => label.includes(t))) return 6;
  return -1;
};

export default function SearchableSelect({
  label,
  icon: Icon,
  value,
  onChange,
  options,
  getLabel,
  placeholder = "Select",
  searchPlaceholder = "Type to search...",
  allowCustom = false,
  hint,
  required,
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const listRef = useRef(null);

  const items = useMemo(
    () =>
      options.map((o) => {
        if (typeof o === "object") return o;
        return { value: o, label: getLabel ? getLabel(o) : o };
      }),
    [options, getLabel]
  );

  const results = useMemo(() => {
    const q = clean(query);
    const typed = query.trim();
    const found = !q
      ? typed ? [] : items
      : items
          .map((o) => ({ o, s: score(o, q) }))
          .filter((r) => r.s >= 0)
          .sort((a, b) => a.s - b.s)
          .map((r) => r.o);
    const exact = found.some((o) => clean(o.label) === q || clean(o.value) === q);
    if (allowCustom && typed && !exact) {
      return [...found.slice(0, LIMIT), { value: typed, label: `Use "${typed}"`, custom: true }];
    }
    return found.slice(0, LIMIT);
  }, [items, query, allowCustom]);

  const selected = items.find((o) => o.value === value);

  const openPanel = (initial = "") => {
    setQuery(initial);
    setActive(initial ? 0 : Math.max(0, items.slice(0, LIMIT).findIndex((o) => o.value === value)));
    setOpen(true);
  };

  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) requestAnimationFrame(() => triggerRef.current?.focus({ preventScroll: true }));
  };

  const pick = (option) => {
    onChange(option.value);
    close();
  };

  useEffect(() => {
    if (!open) return;
    const onClick = (e) => {
      // composedPath, not contains(): the clicked element may already be re-rendered away
      if (!e.composedPath().includes(rootRef.current)) close(false);
    };
    document.addEventListener("click", onClick);
    // Phones: lift the field to the top so the keyboard doesn't cover the list
    if (window.matchMedia("(max-width: 639px)").matches) {
      rootRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
    }
    return () => document.removeEventListener("click", onClick);
  }, [open]);

  useEffect(() => {
    if (open) listRef.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  const onSearchKey = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault(); // never submit the parent form from the search box
      if (!e.nativeEvent.isComposing && results[active]) pick(results[active]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "Tab") {
      close(false);
    }
  };

  // Typing on the focused field opens the list with that letter already entered
  const onTriggerKey = (e) => {
    if (e.key.length === 1 && e.key !== " " && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      openPanel(e.key);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      openPanel();
    }
  };

  const box = "w-full min-h-11 sm:min-h-10 rounded-xl bg-[color:var(--inset)] border text-base sm:text-[13.5px]";

  return (
    <div ref={rootRef} className="scroll-mt-20">
      {label && <span id={`${id}-label`} className="block text-[13px] font-medium text-[color:var(--body)] mb-1.5">{label}</span>}

      {open ? (
        <div className="relative flex items-center">
          <Search className="absolute left-3.5 w-4 h-4 text-[color:var(--muted)] pointer-events-none" />
          <input
            autoFocus
            type="text"
            role="combobox"
            aria-label={label || placeholder}
            aria-expanded="true"
            aria-controls={`${id}-list`}
            aria-activedescendant={results[active] ? `${id}-${active}` : undefined}
            enterKeyHint="done"
            autoComplete="off"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
              if (listRef.current) listRef.current.scrollTop = 0;
            }}
            onKeyDown={onSearchKey}
            placeholder={selected?.label || searchPlaceholder}
            className={cx(box, "pl-10 pr-3 text-[color:var(--ink)] outline-none border-[color:var(--accent)]")}
          />
        </div>
      ) : (
        <button
          ref={triggerRef}
          type="button"
          aria-haspopup="listbox"
          aria-expanded="false"
          aria-required={required}
          aria-labelledby={label ? `${id}-label ${id}-value` : `${id}-value`}
          onClick={() => openPanel()}
          onKeyDown={onTriggerKey}
          className={cx(box, "px-3.5 text-left flex items-center gap-2.5 border-[color:var(--line)] hover:border-[color:var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--accent)]")}
        >
          {Icon && <Icon className="w-4 h-4 shrink-0 text-[color:var(--muted)]" />}
          <span id={`${id}-value`} className={cx("flex-1 min-w-0 truncate", value ? "text-[color:var(--ink)] font-medium" : "text-[color:var(--muted)]")}>
            {selected?.label || value || placeholder}
          </span>
          <ChevronDown className="w-4 h-4 shrink-0 text-[color:var(--muted)]" />
        </button>
      )}

      {open && (
        <ul
          ref={listRef}
          id={`${id}-list`}
          role="listbox"
          aria-label={label || placeholder}
          className="mt-1.5 max-h-[13.5rem] overflow-y-auto overscroll-contain p-1 rounded-xl border border-[color:var(--line)] bg-[color:var(--surface)] shadow-lg"
        >
          {results.map((o, i) => {
            const [, name, code] = String(o.label).match(/^(.*) \(([A-Z&]{2,6})\)$/) || [null, o.label];
            return (
              <li
                key={`${o.value}-${o.custom ? "custom" : "item"}`}
                id={`${id}-${i}`}
                role="option"
                aria-selected={o.value === value}
                onMouseMove={() => setActive(i)}
                onClick={() => pick(o)}
                className={cx(
                  "min-h-10 sm:min-h-9 px-2.5 py-1.5 rounded-lg flex items-center gap-2 cursor-pointer text-[13.5px]",
                  i === active ? "bg-[color:var(--inset)] text-[color:var(--ink)]" : "text-[color:var(--body)]"
                )}
              >
                <span className="flex-1 min-w-0 truncate">{name}</span>
                {code && <span className="text-[11px] font-bold text-[color:var(--muted)]">{code}</span>}
                {o.value === value && !o.custom && <Check className="w-4 h-4 shrink-0 text-[color:var(--accent-soft)]" />}
              </li>
            );
          })}
          {!results.length && <li className="px-3 py-4 text-center text-[13px] text-[color:var(--muted)]">No matches</li>}
        </ul>
      )}
      {hint && !open && <p className="mt-1.5 text-[12px] text-[color:var(--muted)]">{hint}</p>}
    </div>
  );
}