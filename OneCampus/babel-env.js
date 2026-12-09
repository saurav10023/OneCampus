const fs = require('fs');
const path = require('path');

const ENV_FILES = ['.env', '.env.local'];

function parseEnvContent(content) {
  const out = {};
  const lines = content.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).replace(/^export\s+/, '').trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"') && val.length >= 2) ||
      (val.startsWith("'") && val.endsWith("'") && val.length >= 2)
    ) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

function loadEnvMap() {
  const merged = {};
  const parts = [];
  for (const name of ENV_FILES) {
    const full = path.join(__dirname, name);
    if (!fs.existsSync(full)) {
      parts.push(`${name}:missing`);
      continue;
    }
    const text = fs.readFileSync(full, 'utf8');
    const stat = fs.statSync(full);
    parts.push(`${name}:${stat.mtimeMs}:${text.length}`);
    Object.assign(merged, parseEnvContent(text));
  }
  return { merged, signature: parts.join('|') };
}

module.exports = function babelEnvPlugin(api) {
  const { merged, signature } = loadEnvMap();
  if (api && api.cache && typeof api.cache.using === 'function') {
    api.cache.using(() => signature);
  }
  const { types: t } = api;

  return {
    name: 'babel-env-inline',
    visitor: {
      MemberExpression(memberPath) {
        if (memberPath.node.computed || !t.isIdentifier(memberPath.node.property)) return;
        const obj = memberPath.get('object');
        if (!obj.matchesPattern('process.env')) return;
        if (memberPath.parentPath.isAssignmentExpression({ left: memberPath.node })) return;

        const key = memberPath.node.property.name;
        if (!Object.prototype.hasOwnProperty.call(merged, key)) return;
        memberPath.replaceWith(t.stringLiteral(merged[key]));
      },
    },
  };
};
