import { METRICS, type Metric } from './config';
import { addDays } from './dates';
import { inRange, liveProgress } from './rules';
import type { Dim, Progress, Snapshot } from './types';

export interface Comparison { label: string; metric: Metric; current: number | null; previous: number | null; diff: number | null; pct: number | null }

function aggregate(rows: Progress[], m: Metric): number | null {
  const sorted = [...rows].sort((a, b) => a.occurred_on.localeCompare(b.occurred_on) || a.created_at.localeCompare(b.created_at));
  let v = sorted.filter((r) => r.data[m.key] !== undefined && r.data[m.key] !== '').map((r) => Number(r.data[m.key]));
  if (!v.length) return null;
  if (m.key === 'followed') v = v.map((x) => x * 100);
  const total = v.reduce((a, b) => a + b, 0);
  const out = m.agg === 'max' ? Math.max(...v) : m.agg === 'sum' ? total : m.agg === 'avg' ? total / v.length : v[v.length - 1];
  return Math.round(out * 10) / 10;
}

/** Splits grouped metrics (e.g. lifts per exercise) into one series each. */
function series(rows: Progress[], dim: Dim) {
  return METRICS[dim].flatMap((m) => {
    const has = rows.filter((r) => r.data[m.key] !== undefined);
    if (!m.group) return has.length ? [{ label: m.label, metric: m, rows: has }] : [];
    const groups = new Map<string, Progress[]>();
    for (const r of has) {
      const name = String(r.data[m.group] ?? '').trim();
      if (name) groups.set(name.toLowerCase(), [...(groups.get(name.toLowerCase()) ?? []), r]);
    }
    return [...groups.values()].map((g) => ({ label: `${String(g[0].data[m.group!]).trim()} — ${m.label}`, metric: m, rows: g }));
  });
}

function compare(label: string, metric: Metric, current: number | null, previous: number | null): Comparison {
  const diff = current !== null && previous !== null ? Math.round((current - previous) * 10) / 10 : null;
  const pct = diff !== null && previous! > 0 ? Math.round((diff / previous!) * 100) : null;
  return { label, metric, current, previous, diff, pct };
}

/** Compare [from, to] with [prevFrom, prevTo]. */
export function comparePeriods(s: Snapshot, dim: Dim, from: string, to: string, prevFrom: string, prevTo: string): Comparison[] {
  return series(liveProgress(s).filter((p) => p.dimension_id === dim), dim)
    .map((x) => compare(x.label, x.metric, aggregate(inRange(x.rows, from, to), x.metric), aggregate(inRange(x.rows, prevFrom, prevTo), x.metric)))
    .filter((c) => c.current !== null || c.previous !== null);
}

/** days = null means all time: latest entry against the first one. */
export function compareWindow(s: Snapshot, dim: Dim, to: string, days: number | null): Comparison[] {
  if (days) return comparePeriods(s, dim, addDays(to, 1 - days), to, addDays(to, 1 - days * 2), addDays(to, -days));
  return series(liveProgress(s).filter((p) => p.dimension_id === dim), dim).map((x) => {
    const dates = [...new Set(x.rows.map((r) => r.occurred_on))].sort();
    const at = (d: string) => aggregate(x.rows.filter((r) => r.occurred_on === d), x.metric);
    return compare(x.label, x.metric, at(dates[dates.length - 1]), dates.length > 1 ? at(dates[0]) : null);
  });
}

export function trend(s: Snapshot, dim: Dim, from: string, to: string) {
  return series(inRange(liveProgress(s).filter((p) => p.dimension_id === dim), from, to), dim).map((x) => ({
    label: x.label,
    points: [...new Set(x.rows.map((r) => r.occurred_on))].sort()
      .map((d) => ({ date: d, value: aggregate(x.rows.filter((r) => r.occurred_on === d), x.metric)! })),
  }));
}
