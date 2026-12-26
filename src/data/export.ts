import type { Snapshot } from '../domain/types';

export const toJson = (s: Snapshot) => JSON.stringify(s, null, 2);

/** One CSV with a `table` column so every record fits in a single file. */
export function toCsv(s: Snapshot): string {
  const rows: Record<string, unknown>[] = [];
  for (const [table, value] of Object.entries(s)) {
    if (table === 'balances') continue;
    for (const r of Array.isArray(value) ? value : [value]) rows.push({ table, ...(r as object) });
  }
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const cell = (v: unknown) => {
    let t = v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
    if (/^[=+\-@\t\r]/.test(t) && typeof v === 'string') t = "'" + t; // stop spreadsheet formula injection
    return `"${t.replace(/"/g, '""')}"`;
  };
  return [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\r\n');
}

export function download(name: string, text: string, type: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
