const fs = require('fs');
const path = require('path');

let iconMapCache = null;

function getIconMap() {
  if (iconMapCache) return iconMapCache;
  const map = new Map();
  const barrelPath = path.join(
    __dirname,
    'node_modules',
    'lucide-react-native',
    'dist',
    'esm',
    'lucide-react-native.mjs'
  );
  if (!fs.existsSync(barrelPath)) {
    iconMapCache = map;
    return map;
  }
  const src = fs.readFileSync(barrelPath, 'utf8');
  const lineRe = /^export\s+\{([^}]+)\}\s+from\s+'\.\/icons\/([^']+)\.mjs';/gm;
  let match;
  while ((match = lineRe.exec(src))) {
    const specList = match[1].split(',');
    const target = `lucide-react-native/icons/${match[2]}`;
    for (const part of specList) {
      const asMatch = /default\s+as\s+(\w+)/.exec(part);
      if (asMatch) {
        map.set(asMatch[1], target);
      }
    }
  }
  iconMapCache = map;
  return map;
}

module.exports = function babelLucideImports(api) {
  if (api && typeof api.env === 'function' && api.env('test')) {
    return { name: 'babel-lucide-imports-noop', visitor: {} };
  }
  const { types: t } = api;
  const iconMap = getIconMap();

  return {
    name: 'babel-lucide-imports',
    visitor: {
      ImportDeclaration(importPath) {
        if (importPath.node.source.value !== 'lucide-react-native') return;
        const specifiers = importPath.node.specifiers;
        if (!specifiers.length) return;

        const replacements = [];
        const remaining = [];

        for (const spec of specifiers) {
          if (t.isImportSpecifier(spec)) {
            const importedName = t.isIdentifier(spec.imported)
              ? spec.imported.name
              : spec.imported.value;
            const subpath = iconMap.get(importedName);
            if (subpath) {
              replacements.push(
                t.importDeclaration(
                  [t.importDefaultSpecifier(spec.local)],
                  t.stringLiteral(subpath)
                )
              );
              continue;
            }
          }
          remaining.push(spec);
        }

        if (!replacements.length) return;
        if (remaining.length) {
          replacements.push(
            t.importDeclaration(remaining, t.stringLiteral('lucide-react-native'))
          );
        }
        importPath.replaceWithMultiple(replacements);
      },
    },
  };
};
