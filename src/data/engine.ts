/** Local demo mode: the same award rules as the SQL functions in supabase/migrations. */
import { addDays, today } from '../domain/dates';
import { defaultActivities, defaultProfile, FIELDS, per } from '../domain/config';
import { beats, earnedAchievements } from '../domain/rules';
import { DIMS, type Data, type Dim, type LogInput, type Snapshot } from '../domain/types';

const id = () => crypto.randomUUID();
const now = () => new Date().toISOString();

export const emptySnapshot = (username: string): Snapshot => ({
  profile: defaultProfile(id(), username), activities: defaultActivities(id),
  logs: [], txs: [], progress: [], weekly: [], monthly: [], targets: [], unlocks: [], balances: per(0),
});

export function cleanData(dim: Dim, data: Data | null): Data | null {
  if (!data) return null;
  const out: Data = {};
  for (const f of FIELDS[dim]) {
    const v = data[f.key];
    if (v === undefined || v === '') continue;
    if (f.type === 'number') {
      const n = Number(v);
      if (!Number.isFinite(n) || n < 0 || n > (f.max ?? 1e9)) throw new Error(`${f.label}: enter a number from 0 to ${f.max ?? '1,000,000,000'}.`);
      out[f.key] = n;
    } else if (f.type === 'bool') out[f.key] = Boolean(v);
    else out[f.key] = String(v).slice(0, 500);
  }
  return Object.keys(out).length ? out : null;
}

function checkDate(d: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d > today() || d < addDays(today(), -30))
    throw new Error('Pick a date within the last 30 days.');
}

function finish(s: Snapshot): Snapshot {
  for (const d of DIMS) s.balances[d] = s.txs.filter((t) => t.dimension_id === d).reduce((a, t) => a + t.amount, 0);
  for (const a of earnedAchievements(s))
    if (!s.unlocks.some((u) => u.achievement_id === a)) s.unlocks.push({ achievement_id: a, unlocked_at: now() });
  return s;
}

function reverse(s: Snapshot, logId: string, reason: string) {
  const log = s.logs.find((l) => l.id === logId && !l.deleted_at);
  if (!log) throw new Error('That entry no longer exists.');
  log.deleted_at = now();
  for (const p of s.progress) if (p.log_id === logId) p.deleted_at = log.deleted_at;
  if (log.xp_awarded > 0)
    s.txs.push({ id: id(), dimension_id: log.dimension_id, log_id: logId, amount: -log.xp_awarded, kind: 'reversal',
      description: `${reason}: ${log.activity_name}`, occurred_on: log.occurred_on, created_at: now() });
}

export function logActivity(prev: Snapshot, input: LogInput): { snapshot: Snapshot; awarded: number } {
  const s = structuredClone(prev);
  const done = s.logs.find((l) => l.request_id === input.request_id);
  if (done) return { snapshot: s, awarded: done.xp_awarded };
  const act = s.activities.find((a) => a.id === input.activity_id && !a.archived);
  if (!act) throw new Error('Activity not found.');
  checkDate(input.occurred_on);
  if (input.replaces) reverse(s, input.replaces, 'Edited');
  const data = cleanData(act.dimension_id, input.data);
  const sameDay = s.logs.filter((l) => !l.deleted_at && l.occurred_on === input.occurred_on);
  if (sameDay.filter((l) => l.activity_id === act.id).length >= act.max_per_day)
    throw new Error(`"${act.name}" is limited to ${act.max_per_day} per day. Already logged.`);
  if (act.requires_pr) {
    const ex = String(data?.exercise ?? '').trim().toLowerCase();
    const mine = { w: Number(data?.weight ?? 0), r: Number(data?.reps ?? 0) };
    const old = s.progress.filter((p) => !p.deleted_at && p.dimension_id === 'strength' && p.occurred_on <= input.occurred_on &&
      String(p.data.exercise ?? '').trim().toLowerCase() === ex);
    if (!ex || !old.length || !old.every((p) => beats(mine, { w: Number(p.data.weight ?? 0), r: Number(p.data.reps ?? 0) })))
      throw new Error('A record needs an exercise, weight and reps that beat your earlier entries for it.');
  }
  const used = sameDay.filter((l) => l.dimension_id === act.dimension_id).reduce((a, l) => a + l.xp_awarded, 0);
  const awarded = Math.max(0, Math.min(act.xp, s.profile.daily_caps[act.dimension_id] - used));
  const logId = id(), at = now();
  s.logs.push({ id: logId, activity_id: act.id, dimension_id: act.dimension_id, activity_name: act.name, occurred_on: input.occurred_on,
    notes: input.notes.slice(0, 1000), xp_awarded: awarded, request_id: input.request_id, replaces: input.replaces ?? null, deleted_at: null, created_at: at });
  if (awarded > 0)
    s.txs.push({ id: id(), dimension_id: act.dimension_id, log_id: logId, amount: awarded, kind: 'award',
      description: act.name, occurred_on: input.occurred_on, created_at: at });
  if (data) s.progress.push({ id: id(), dimension_id: act.dimension_id, log_id: logId, occurred_on: input.occurred_on, data, deleted_at: null, created_at: at });
  return { snapshot: finish(s), awarded };
}

export function voidLog(prev: Snapshot, logId: string): Snapshot {
  const s = structuredClone(prev);
  reverse(s, logId, 'Deleted');
  return finish(s);
}

export function addProgress(prev: Snapshot, dim: Dim, date: string, data: Data): Snapshot {
  const s = structuredClone(prev);
  checkDate(date);
  const clean = cleanData(dim, data);
  if (!clean) throw new Error('Enter at least one measurement.');
  s.progress.push({ id: id(), dimension_id: dim, log_id: null, occurred_on: date, data: clean, deleted_at: null, created_at: now() });
  return finish(s);
}

export function voidProgress(prev: Snapshot, pid: string): Snapshot {
  const s = structuredClone(prev);
  const p = s.progress.find((x) => x.id === pid);
  if (p) p.deleted_at = now();
  return finish(s);
}
export { finish };
