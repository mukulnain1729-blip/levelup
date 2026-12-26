/** All dates are local calendar days as YYYY-MM-DD strings. */
export const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const today = () => iso(new Date());
export const parse = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s: string, n: number) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const weekStart = (s: string) => addDays(s, -((parse(s).getDay() + 6) % 7)); // Monday
export const monthOf = (s: string) => s.slice(0, 7);
export const addMonths = (m: string, n: number) => { const [y, mo] = m.split('-').map(Number); return iso(new Date(y, mo - 1 + n, 1)).slice(0, 7); };
export const monthEnd = (m: string) => addDays(addMonths(m, 1) + '-01', -1);
export const daysBetween = (a: string, b: string) => Math.round((parse(b).getTime() - parse(a).getTime()) / 86400000);
export const range = (from: string, to: string) => Array.from({ length: Math.max(0, daysBetween(from, to) + 1) }, (_, i) => addDays(from, i));
export const short = (s: string) => parse(s).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
