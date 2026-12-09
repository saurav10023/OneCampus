export const GROUP_KINDS = ['lab', 'elective', 'tutorial', 'other'];

const MAX_KEY = 20;
const MAX_LABEL = 40;
const KEY_PATTERN = /^[a-z0-9_-]+$/;

export const slugKey = (s = '') =>
  String(s)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_KEY)
    .replace(/-+$/g, '');

export const emptyGroup = () => ({ key: '', label: '', kind: 'lab', existing: false });

export const fromApiGroups = (groups) =>
  Array.isArray(groups)
    ? groups
        .filter((g) => g && (g.key || g.label))
        .map((g) => ({
          key: String(g.key ?? ''),
          label: String(g.label ?? ''),
          kind: GROUP_KINDS.includes(g.kind) ? g.kind : 'lab',
          existing: true,
        }))
    : [];

export const updateRow = (rows, index, field, value) =>
  rows.map((r, i) => (i === index ? { ...r, [field]: value } : r));

export const removeRow = (rows, index) => rows.filter((_, i) => i !== index);

export const cleanGroups = (rows) => {
  const groups = [];
  const seen = new Map();

  for (let i = 0; i < (rows || []).length; i++) {
    const row = rows[i] || {};
    const rawKey = String(row.key ?? '').trim();
    const rawLabel = String(row.label ?? '').trim();
    if (!rawKey && !rawLabel) continue;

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
      kind: GROUP_KINDS.includes(row.kind) ? row.kind : 'lab',
    });
  }

  return { groups, error: '' };
};
