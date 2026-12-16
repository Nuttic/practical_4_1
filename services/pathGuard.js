
const path = require('path');

function resolveSafePath(baseDir, filename) {
  if (typeof filename !== 'string' || filename.length === 0) {
    return null;
  }

  if (path.basename(filename) !== filename || filename.includes('\0')) {
    return null;
  }

  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, filename);
  const baseWithSep = resolvedBase.endsWith(path.sep)
    ? resolvedBase
    : resolvedBase + path.sep;

  if (!resolvedTarget.startsWith(baseWithSep)) {
    return null;
  }

  return resolvedTarget;
}

module.exports = { resolveSafePath };