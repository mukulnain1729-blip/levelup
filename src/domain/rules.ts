import { addDays, daysBetween, weekStart } from './dates';
import { DIMS, type Dim, type Log, type Progress, type Snapshot } from './types';

/** XP needed to reach `level` (1-based). Past the configured list each gap grows by 100. */
export function thresholdFor(level: number, t: number[]): number {
  if (level <= t.length) return t[level - 1];
  let total = t[t.length - 1];
  let gap = t.length > 1 ? total - t[t.length - 2] : 100;
  for (let l = t.length; l < level; l++) { gap += 100; total += gap; }
  return total;
}

export function levelInfo(xp: number, t: number[]) {
  let level = 1;
  while (xp >= thresholdFor(level + 1, t)) level++;
  const floor = thresholdFor(level, t), next = thresholdFor(level + 1, t);
  const into = xp - floor, need = next - floor;
  return { level, into, need, remaining: next - xp, next, pct: Math.min(100, Math.floor((into / need) * 100)) };
}

export const overallLevel = (s: Snapshot) =>
  Math.floor(DIMS.reduce((a, d) => a + levelInfo(s.balances[d], s.profile.thresholds).level, 0) / DIMS.length);

export const liveLogs = (s: Snapshot) => s.logs.filter((l) => !l.deleted_at);
export const liveProgress = (s: Snapshot) => s.progress.filter((p) => !p.deleted_at);
export const inRange = <T extends { occurred_on: string }>(xs: T[], from: string, to: string) =>
  xs.filter((x) => x.occurred_on >= from && x.occurred_on <= to);
export const xpBetween = (s: Snapshot, from: string, to: string, dim?: Dim) =>
  inRange(s.txs, from, to).filter((t) => !dim || t.dimension_id === dim).reduce((a, t) => a + t.amount, 0);
export const activeDays = (logs: Log[]) => new Set(logs.map((l) => l.occurred_on)).size;

/** Active days against the weekly target over 1 to 4 weeks (shorter history counts as one week). Rest days are expected. */
export function consistency(s: Snapshot, to: string, days = 28): number | null {
  const logs = liveLogs(s);
  if (!logs.length) return null;
  const first = logs.reduce((m, l) => (l.occurred_on < m ? l.occurred_on : m), logs[0].occurred_on);
  if (first > to) return null;
  const span = Math.min(days, daysBetween(first, to) + 1);
  const expected = Math.max(1, (s.profile.active_days_target * Math.max(7, span)) / 7);
  return Math.min(100, Math.round((activeDays(inRange(logs, addDays(to, -(span - 1)), to)) / expected) * 100));
}

export function longestWeekStreak(logs: Log[]): number {
  const weeks = [...new Set(logs.map((l) => weekStart(l.occurred_on)))].sort();
  let best = 0, run = 0, prev = '';
  for (const w of weeks) { run = prev && addDays(prev, 7) === w ? run + 1 : 1; best = Math.max(best, run); prev = w; }
  return best;
}

const lift = (p: Progress) => ({ ex: String(p.data.exercise ?? '').trim().toLowerCase(), w: Number(p.data.weight ?? 0), r: Number(p.data.reps ?? 0) });
export const beats = (a: { w: number; r: number }, b: { w: number; r: number }) => a.w > b.w || (a.w === b.w && a.r > b.r);

/** Lifts that beat every earlier lift of the same exercise. The first entry is a baseline, not a record. */
export function personalRecords(progress: Progress[]) {
  const best = new Map<string, { w: number; r: number }>();
  const out: Progress[] = [];
  const sorted = progress.filter((p) => p.dimension_id === 'strength' && !p.deleted_at)
    .sort((a, b) => a.occurred_on.localeCompare(b.occurred_on) || a.created_at.localeCompare(b.created_at));
  for (const p of sorted) {
    const l = lift(p);
    if (!l.ex || !(l.w > 0 || l.r > 0)) continue;
    const prev = best.get(l.ex);
    if (prev && beats(l, prev)) out.push(p);
    if (!prev || beats(l, prev)) best.set(l.ex, l);
  }
  return out;
}

export function earnedAchievements(s: Snapshot): string[] {
  const logs = liveLogs(s), prog = liveProgress(s);
  const sum = (dim: Dim, k: string) => prog.filter((p) => p.dimension_id === dim).reduce((a, p) => a + Number(p.data[k] ?? 0), 0);
  const key = new Map(s.activities.map((a) => [a.id, a.key]));
  const count = (k: string) => logs.filter((l) => key.get(l.activity_id) === k).length;
  const checks: Record<string, boolean> = {
    xp_100: DIMS.reduce((a, d) => a + s.balances[d], 0) >= 100,
    level_up: DIMS.some((d) => levelInfo(s.balances[d], s.profile.thresholds).level > 1),
    weeks_7: longestWeekStreak(logs) >= 7,
    study_100: sum('studies', 'hours') >= 100,
    first_pr: personalRecords(prog).length > 0,
    combat_20: count('combat_training') >= 20,
    paid_project: count('paid_milestone') >= 1,
    money_goal: s.profile.money_milestone > 0 && sum('money', 'income') >= s.profile.money_milestone,
  };
  return Object.keys(checks).filter((k) => checks[k]);
}

