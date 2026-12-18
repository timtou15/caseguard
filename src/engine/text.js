/**
 * Text utilities: response macros, CSV export and a seeded random generator.
 */

/** Read "a.b.c" from an object. */
export function getPath(obj, path) {
  return path.split('.').reduce((acc, key) => (acc == null ? undefined : acc[key]), obj);
}

/**
 * Render a response macro: "Hi {{customer.firstName}}" → "Hi Ana".
 * Unknown placeholders are kept visible and reported, so an analyst never sends
 * a message with a silently empty field.
 */
export function renderTemplate(template, vars) {
  const missing = [];
  const text = template.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (match, path) => {
    const value = getPath(vars, path);
    if (value == null || value === '') {
      missing.push(path);
      return match;
    }
    return String(value);
  });
  return { text, missing: [...new Set(missing)] };
}

/**
 * Build CSV (RFC 4180) from rows. Cells starting with = + - @ are prefixed with
 * a quote to prevent formula injection when the file is opened in Excel/Sheets.
 * @param {object[]} rows
 * @param {{key: string, label: string}[]} columns
 */
export function toCSV(rows, columns) {
  const cell = (value) => {
    let s = value == null ? '' : String(value);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = columns.map((c) => cell(c.label)).join(',');
  const body = rows.map((row) => columns.map((c) => cell(getPath(row, c.key))).join(','));
  return [header, ...body].join('\r\n');
}

/** Deterministic PRNG (mulberry32) so the demo dataset is reproducible. */
export function createRandom(seed = 1) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (min, max) => Math.floor(next() * (max - min + 1)) + min;
  return {
    next,
    int,
    float: (min, max) => next() * (max - min) + min,
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    chance: (p) => next() < p,
    /** entries: [[value, weight], ...] */
    weighted(entries) {
      const total = entries.reduce((acc, [, w]) => acc + w, 0);
      let r = next() * total;
      for (const [value, w] of entries) {
        r -= w;
        if (r < 0) return value;
      }
      return entries[entries.length - 1][0];
    },
  };
}
