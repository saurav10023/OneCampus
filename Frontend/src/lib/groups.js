// src/lib/groups.js
// One place that turns the "Lab batches / groups" rows in a form into a clean,
// valid `groups` array for the API. Used by CRStudio (create) and CRSchedule (edit).

export const GROUP_KINDS = ["lab", "elective", "tutorial", "other"];

// Backend limits for an official schedule group.
const MAX_KEY = 20; // lowercase a-z 0-9 _ -
const MAX_LABEL = 40;
const KEY_PATTERN = /^[a-z0-9_-]+$/;

// "Lab Batch B1" -> "lab-batch-b1"
export const slugKey = (s = "") =>
  String(s)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_KEY)
    .replace(/-+$/g, "");

// A fresh empty row for the form.
export const emptyGroup = () => ({ key: "", label: "", kind: "lab", existing: false });

// Rows for the edit form, built from whatever the API returned.
// Existing keys are flagged so the UI can lock them (classes may point at them).
export const fromApiGroups = (groups) =>
  Array.isArray(groups)
    ? groups
        .filter((g) => g && (g.key || g.label))
        .map((g) => ({
          key: String(g.key ?? ""),
          label: String(g.label ?? ""),
          kind: GROUP_KINDS.includes(g.kind) ? g.kind : "lab",
          existing: true,
        }))
    : [];

// Immutable row update: setGroups((rows) => updateRow(rows, i, "label", value))
export const updateRow = (rows, index, field, value) =>
  rows.map((r, i) => (i === index ? { ...r, [field]: value } : r));

export const removeRow = (rows, index) => rows.filter((_, i) => i !== index);

/**
 * Validate and normalise form rows.
 * Returns { groups, error }.  If `error` is a non-empty string, show it and do not submit.
 *
 * Rules:
 *  - fully empty rows are skipped
 *  - a missing key is generated from the label (so label-only rows are NOT dropped)
 *  - keys are lowercased and must use only a-z, 0-9, _ and - (max 20 characters)
 *  - labels are at most 40 characters
 *  - keys must be unique; duplicates are reported, never silently merged
 *  - invalid kinds fall back to "lab"
 */
export const cleanGroups = (rows) => {
  const groups = [];
  const seen = new Map(); // key -> 1-based row number

  for (let i = 0; i < (rows || []).length; i++) {
    const row = rows[i] || {};
    const rawKey = String(row.key ?? "").trim();
    const rawLabel = String(row.label ?? "").trim();
    if (!rawKey && !rawLabel) continue; // untouched row

    const key = (rawKey || slugKey(rawLabel)).toLowerCase();
    if (!key) return { groups: [], error: `Group ${i + 1}: add a key (letters or numbers).` };
    if (key.length > MAX_KEY) return { groups: [], error: `Group ${i + 1}: key must be ${MAX_KEY} characters or fewer.` };
    if (!KEY_PATTERN.test(key)) {
      return { groups: [], error: `Group ${i + 1}: the key may only use letters, numbers, "_" and "-".` };
    }
    if (rawLabel.length > MAX_LABEL) return { groups: [], error: `Group ${i + 1}: label must be ${MAX_LABEL} characters or fewer.` };

    if (seen.has(key)) {
      return { groups: [], error: `Groups ${seen.get(key)} and ${i + 1} both use the key "${key}". Each group needs a unique key.` };
    }
    seen.set(key, i + 1);

    groups.push({
      key,
      label: rawLabel || key,
      kind: GROUP_KINDS.includes(row.kind) ? row.kind : "lab",
    });
  }

  return { groups, error: "" };
};

const CATEGORY_DEFS = [
  { id: "lab", title: "Lab batch", hint: "Pick the 1 lab batch assigned to you.", exclusive: true, badge: "Pick 1" },
  { id: "pe1", title: "PE I elective", hint: "Pick the 1 elective you enrolled in.", exclusive: true, badge: "Pick 1" },
  { id: "pe2", title: "PE II elective", hint: "Pick the 1 PE-II subject you enrolled in.", exclusive: true, badge: "Pick 1" },
  { id: "pe3", title: "PE III elective", hint: "Pick the 1 PE-III subject you enrolled in.", exclusive: true, badge: "Pick 1" },
  { id: "pe4", title: "PE IV elective", hint: "Pick the 1 PE-IV subject you enrolled in.", exclusive: true, badge: "Pick 1" },
  { id: "mc", title: "Mandatory course (MC)", hint: "Pick your 1 MC activity.", exclusive: true, badge: "Pick 1" },
  { id: "elective", title: "Electives", hint: "Select any electives you are taking.", exclusive: false, badge: "Optional" },
  { id: "other", title: "Other groups", hint: "Select any group that applies to you.", exclusive: false, badge: "Optional" },
];

const classifyGroup = (g) => {
  const key = String(g?.key || "").toLowerCase();
  const label = String(g?.label || g?.key || "").trim();

  if (key.startsWith("pe1_") || /^PE\s*I\s*:/i.test(label)) {
    return { cat: "pe1", clean: label.replace(/^PE\s*I\s*:\s*/i, "") };
  }
  if (key.startsWith("pe2_") || /^PE\s*II\s*:/i.test(label)) {
    return { cat: "pe2", clean: label.replace(/^PE\s*II\s*:\s*/i, "") };
  }
  if (key.startsWith("pe3_") || /^PE\s*III\s*:/i.test(label)) {
    return { cat: "pe3", clean: label.replace(/^PE\s*III\s*:\s*/i, "") };
  }
  if (key.startsWith("pe4_") || /^PE\s*IV\s*:/i.test(label)) {
    return { cat: "pe4", clean: label.replace(/^PE\s*IV\s*:\s*/i, "") };
  }
  if (key.startsWith("mc_") || /^MC\s*:/i.test(label)) {
    return { cat: "mc", clean: label.replace(/^MC\s*:\s*/i, "") };
  }
  if (key.startsWith("lab_") || g?.kind === "lab") {
    return { cat: "lab", clean: label };
  }
  if (g?.kind === "elective") return { cat: "elective", clean: label };
  return { cat: "other", clean: label };
};

const splitLabel = (text) => {
  for (const sep of [" — ", " · ", ": "]) {
    const idx = text.indexOf(sep);
    if (idx > 0 && idx < text.length - sep.length) {
      return { primary: text.slice(0, idx).trim(), detail: text.slice(idx + sep.length).trim() };
    }
  }
  return { primary: text, detail: "" };
};

/**
 * Organise flat schedule groups into guided sections (Lab batch, PE II, PE III, MC, etc.)
 * so students know exactly where to pick 1 option vs multiple.
 */
export const partitionScheduleGroups = (rawGroups = []) => {
  if (!Array.isArray(rawGroups) || rawGroups.length === 0) return [];
  const buckets = new Map();

  for (const g of rawGroups) {
    if (!g?.key) continue;
    const { cat, clean } = classifyGroup(g);
    const { primary, detail } = splitLabel(clean || g.key);
    if (!buckets.has(cat)) buckets.set(cat, []);
    buckets.get(cat).push({ ...g, primary, detail, fullLabel: clean || g.label || g.key });
  }

  return CATEGORY_DEFS.filter((def) => buckets.has(def.id)).map((def) => {
    const items = buckets.get(def.id);
    const exclusive = def.exclusive && items.length > 1;
    return {
      ...def,
      exclusive,
      badge: exclusive ? "Pick 1" : "Optional",
      items,
    };
  });
};

export const toggleGroupSelection = (currentKeys = [], key, sections = []) => {
  if (currentKeys.includes(key)) return currentKeys.filter((k) => k !== key);
  const ownerSection = sections.find((sec) => sec.items.some((it) => it.key === key));
  if (ownerSection?.exclusive) {
    const siblings = new Set(ownerSection.items.map((it) => it.key));
    return [...currentKeys.filter((k) => !siblings.has(k)), key];
  }
  return [...currentKeys, key];
};