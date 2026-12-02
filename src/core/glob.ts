/**
 * Minimal glob: `*` does not cross `/`, `**` crosses directories, `?` is one
 * character; exact paths match exactly. Pure functions, no filesystem access.
 */

/** Normalize a declared path: strip `./`, fold empty segments, resolve `.` / `..` literally. */
export function normalizePath(input: string): string {
  const trimmed = input.trim();
  if (trimmed === '') return '';

  const replaced = trimmed.replace(/\\/g, '/');
  const absolute = replaced.startsWith('/');
  const segments: string[] = [];

  for (const segment of replaced.split('/')) {
    if (segment === '' || segment === '.') continue;
    if (segment === '..') {
      if (segments.length > 0 && segments[segments.length - 1] !== '..') segments.pop();
      else if (!absolute) segments.push('..');
      continue;
    }
    segments.push(segment);
  }

  const body = segments.join('/');
  return absolute ? `/${body}` : body;
}

function escapeRegExp(char: string): string {
  return /[.*+?^${}()|[\]\\]/.test(char) ? `\\${char}` : char;
}

function globToRegExp(pattern: string): RegExp {
  let source = '^';
  for (let index = 0; index < pattern.length; index += 1) {
    const char = pattern[index] ?? '';
    if (char === '*') {
      if (pattern[index + 1] === '*') {
        index += 1;
        if (pattern[index + 1] === '/') {
          index += 1;
          source += '(?:.*/)?';
        } else {
          source += '.*';
        }
      } else {
        source += '[^/]*';
      }
    } else if (char === '?') {
      source += '[^/]';
    } else {
      source += escapeRegExp(char);
    }
  }
  return new RegExp(`${source}$`);
}

export function matchGlob(pattern: string, filePath: string): boolean {
  const normalizedPattern = normalizePath(pattern);
  const normalizedPath = normalizePath(filePath);
  if (normalizedPattern === '') return normalizedPath === '';
  return globToRegExp(normalizedPattern).test(normalizedPath);
}

export function matchesAny(patterns: readonly string[], filePath: string): boolean {
  return patterns.some((pattern) => matchGlob(pattern, filePath));
}
