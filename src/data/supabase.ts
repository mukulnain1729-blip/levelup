import { createClient } from '@supabase/supabase-js';
import { DIMS, type PerDim, type Snapshot } from '../domain/types';
import { per } from '../domain/config';
import type { Backend } from './backend';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const supabase = url && key ? createClient(url, key) : null;

export function createSupabaseBackend(userId: string): Backend {
  const db = supabase!;
  const check = <T,>(r: { data: T; error: { message: string } | null }): T => {
    if (r.error) throw new Error(r.error.message);
    return r.data;
  };
  /** PostgREST returns at most 1000 rows per request, so page through everything. */
  async function all<T>(table: string, order: string[]): Promise<T[]> {
    const out: T[] = [];
    for (let from = 0; ; from += 1000) {
      let q = db.from(table).select('*');
      for (const o of order) q = q.order(o);
      const rows = check(await q.range(from, from + 999)) as T[];
      out.push(...rows);
      if (rows.length < 1000) return out;
    }
  }
  const rpc = async (fn: string, args?: Record<string, unknown>) => check(await db.rpc(fn, args));

  return {
    async load() {
      // suspended accounts skip provisioning and load read-only
      const me = check(await db.from('profiles').select('suspended').eq('id', userId)) as { suspended: boolean }[];
      if (!me[0]?.suspended) await rpc('ensure_account');
      const [profiles, activities, logs, txs, progress, weekly, monthly, targets, unlocks, balances] = await Promise.all([
        all<Snapshot['profile']>('profiles', ['id']), all('activities', ['created_at', 'id']), all('activity_logs', ['created_at', 'id']),
        all('xp_transactions', ['created_at', 'id']), all('progress_records', ['created_at', 'id']), all('weekly_reviews', ['week_start']),
        all('monthly_reviews', ['month']), all('user_targets', ['week_start', 'dimension_id']), all('user_achievements', ['achievement_id']),
        all<{ dimension_id: keyof PerDim; xp: number }>('xp_balances', ['dimension_id']),
      ]);
      const b = per(0);
      for (const r of balances) b[r.dimension_id] = Number(r.xp);
      return { profile: profiles[0], activities, logs, txs, progress, weekly, monthly, targets, unlocks, balances: b } as Snapshot;
    },
    async log(i) {
      const awarded = await rpc('log_activity', { p_activity: i.activity_id, p_date: i.occurred_on, p_notes: i.notes,
        p_data: i.data, p_request: i.request_id, p_replaces: i.replaces ?? null });
      return { awarded: Number(awarded) };
    },
    async voidLog(id) { await rpc('void_log', { p_log: id }); },
    async addProgress(d, date, data) { await rpc('add_progress', { p_dim: d, p_date: date, p_data: data }); },
    async voidProgress(id) { await rpc('void_progress', { p_id: id }); },
    async saveProfile(patch) {
      const { id: _i, created_at: _c, role: _r, suspended: _s, ...rest } = patch;
      check(await db.from('profiles').update(rest).eq('id', userId));
      await rpc('refresh_achievements_self');
    },
    async saveActivity(a) {
      const row = { name: a.name.trim(), xp: a.xp, max_per_day: a.max_per_day, archived: a.archived };
      check(a.id ? await db.from('activities').update(row).eq('id', a.id)
        : await db.from('activities').insert({ ...row, dimension_id: a.dimension_id, user_id: userId }));
    },
    async saveWeekly(r) { check(await db.from('weekly_reviews').upsert({ ...r, user_id: userId }, { onConflict: 'user_id,week_start' })); },
    async saveMonthly(r) { check(await db.from('monthly_reviews').upsert({ ...r, user_id: userId }, { onConflict: 'user_id,month' })); },
    async saveTargets(week_start, t) {
      check(await db.from('user_targets').upsert(DIMS.map((d) => ({ user_id: userId, week_start, dimension_id: d, xp: t[d] })),
        { onConflict: 'user_id,week_start,dimension_id' }));
    },
    async deleteAccount() { await rpc('delete_account'); await db.auth.signOut(); },
  };
}
