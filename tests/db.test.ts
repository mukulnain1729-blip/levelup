/** Runs the real migration in Postgres (PGlite) with a minimal stand-in for Supabase auth. */
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { today } from '../src/domain/dates';

const db = new PGlite();
const A = '00000000-0000-0000-0000-00000000000a', B = '00000000-0000-0000-0000-00000000000b';
const as = async (user: string | null) => {
  await db.exec(`reset role; select set_config('request.sub', '${user ?? ''}', false); set role ${user ? 'authenticated' : 'anon'};`);
};
const q = async <T = Record<string, unknown>>(sql: string, p?: unknown[]) => (await db.query<T>(sql, p)).rows;
const actId = async (key: string) => (await q<{ id: string }>(`select id from activities where key = $1`, [key]))[0].id;
const log = async (key: string, data: object | null = null, rid: string = crypto.randomUUID()) =>
  (await q<{ x: number }>(`select log_activity($1, $2, '', $3::jsonb, $4) as x`, [await actId(key), today(), data && JSON.stringify(data), rid]))[0].x;

beforeAll(async () => {
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.sub', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
    insert into auth.users (id, email) values ('${A}', 'a@x.test'), ('${B}', 'b@x.test');`);
  for (const f of ['0001_levelup', '0002_accounts_admin']) await db.exec(readFileSync(`supabase/migrations/${f}.sql`, 'utf8'));
});

describe('database', () => {
  it('seeds an account once', async () => {
    await as(A); await q('select ensure_account()'); await q('select ensure_account()');
    expect(await q('select * from activities')).toHaveLength(13);
  });
  it('awards, deduplicates, limits and caps on the server', async () => {
    await as(A);
    expect(await log('gym_session', { exercise: 'Squat', weight: 80, reps: 5 }, A)).toBe(20);
    expect(await log('gym_session', null, A)).toBe(20);
    await expect(log('gym_session')).rejects.toThrow(/limited/);
    await expect(log('beat_record', { exercise: 'squat', weight: 80, reps: 5 })).rejects.toThrow(/beat/);
    expect(await log('beat_record', { exercise: 'squat', weight: 85, reps: 5 })).toBe(10);
    const got = []; for (let i = 0; i < 6; i++) got.push(await log('study_hour'));
    expect(got).toEqual([10, 10, 10, 10, 10, 10]);
    expect(await log('hard_problems')).toBe(0);
    expect(await q(`select xp from xp_balances where dimension_id = 'studies'`)).toEqual([{ xp: 60 }]);
    const unlocked = async () => (await q<{ achievement_id: string }>('select achievement_id from user_achievements order by 1')).map((r) => r.achievement_id);
    expect(await unlocked()).toEqual(['first_pr']); // 90 XP so far
    expect(await log('combat_training')).toBe(20);
    expect(await unlocked()).toEqual(['first_pr', 'xp_100']);
  });
  it('reverses with an audit trail', async () => {
    await as(A);
    const [l] = await q<{ id: string }>(`select id from activity_logs where activity_name like 'Beat%'`);
    await q('select void_log($1)', [l.id]);
    expect(await q('select amount from xp_transactions where log_id = $1 order by created_at', [l.id])).toEqual([{ amount: 10 }, { amount: -10 }]);
    await expect(q('select void_log($1)', [l.id])).rejects.toThrow();
  });
  it('blocks direct writes to XP, logs, achievements and protected columns', async () => {
    await as(A);
    for (const sql of [
      `insert into xp_transactions (user_id, dimension_id, log_id, amount, kind, description, occurred_on) select user_id, dimension_id, id, 999, 'award', 'x', occurred_on from activity_logs limit 1`,
      `update xp_transactions set amount = 9999`, `delete from xp_transactions`, `update activity_logs set xp_awarded = 999`,
      `insert into user_achievements (user_id, achievement_id) values ('${A}', 'study_100')`,
      `update profiles set id = '${B}'`, `update activities set requires_pr = false`, `select private.reverse_log('${A}', gen_random_uuid(), 'x')`,
    ]) await expect(db.exec(sql), sql).rejects.toThrow(/permission denied/);
  });
  it('validates input', async () => {
    await as(A);
    await expect(q(`update profiles set daily_caps = '{"strength":100000}'`)).rejects.toThrow();
    await expect(q(`update profiles set thresholds = '{0,100,50}'`)).rejects.toThrow();
    await expect(q(`update activities set xp = 100000`)).rejects.toThrow();
    await expect(log('combat_training', { footwork: 99 })).rejects.toThrow(/between/);
    await expect(q(`select add_progress('money', $1, '{"nope":1}')`, [today()])).rejects.toThrow(/Unknown/);
  });
  it('isolates users', async () => {
    await as(A);
    await q(`select add_progress('money', $1, '{"income":5000}')`, [today()]);
    const actA = await actId('checkin');
    const [logA] = await q<{ id: string }>('select id from activity_logs where deleted_at is null limit 1');
    await as(B); await q('select ensure_account()');
    for (const t of ['activity_logs', 'xp_transactions', 'progress_records', 'user_achievements', 'xp_balances'])
      expect(await q(`select * from ${t}`), t).toHaveLength(0);
    expect(await q('select * from profiles')).toHaveLength(1);
    await expect(q(`select log_activity($1, $2, '', null, gen_random_uuid())`, [actA, today()])).rejects.toThrow(/not found/);
    await expect(q('select void_log($1)', [logA.id])).rejects.toThrow(/no longer/);
    await expect(q(`insert into weekly_reviews (user_id, week_start) values ('${A}', '2026-12-21')`)).rejects.toThrow(/row-level/);
  });
  it('denies anonymous access', async () => {
    await as(null);
    await expect(q('select * from profiles')).rejects.toThrow(/permission/);
    await expect(q('select ensure_account()')).rejects.toThrow(/permission/);
  });
  it('keeps admin tools and roles away from ordinary users', async () => {
    await as(B);
    for (const sql of [`select * from admin_users()`, `select admin_stats()`, `select admin_update_user('${A}', 'suspend')`, `select admin_save_settings(false, '')`])
      await expect(q(sql), sql).rejects.toThrow(/Admins only/);
    await expect(q(`update profiles set role = 'admin'`)).rejects.toThrow(/permission/);
    await expect(q('select * from admin_audit')).rejects.toThrow(/permission/);
  });
  it('lets an admin suspend, which blocks every write but not reads', async () => {
    await db.exec(`reset role; update profiles set role = 'admin' where id = '${A}'`);
    await as(A);
    expect(await q('select * from admin_users()')).toHaveLength(2);
    expect(await q('select * from activity_logs where user_id <> $1', [A])).toHaveLength(0);
    await expect(q(`select admin_update_user('${A}', 'suspend')`)).rejects.toThrow(/own account/);
    await expect(q('select delete_account()')).rejects.toThrow(/only admin/);
    await q(`select admin_update_user('${B}', 'suspend')`);
    await as(B);
    expect(await q('select * from activities')).toHaveLength(13);
    await expect(q('select ensure_account()')).rejects.toThrow(/suspended/);
    await expect(q(`select add_progress('money', $1, '{"income":1}')`, [today()])).rejects.toThrow(/suspended/);
    await expect(q(`insert into weekly_reviews (user_id, week_start) values ('${B}', '2026-12-21')`)).rejects.toThrow(/row-level/);
    expect((await db.query(`update profiles set username = 'x'`)).affectedRows).toBe(0);
    await as(A); await q(`select admin_update_user('${B}', 'restore')`);
    await as(B); await q(`select add_progress('money', $1, '{"income":1}')`, [today()]);
  });
  it('enforces closed registration and provisions new users', async () => {
    await as(A); await q(`select admin_save_settings(false, 'hi')`);
    await db.exec('reset role');
    const C = '00000000-0000-0000-0000-00000000000c';
    const add = () => db.exec(`insert into auth.users (id, email, raw_user_meta_data) values ('${C}', 'c@x.test', '{"username":"Cee"}')`);
    await expect(add()).rejects.toThrow(/closed/);
    await as(A); await q(`select admin_save_settings(true, '')`); await db.exec('reset role'); await add();
    expect(await q(`select username, role from profiles where id = '${C}'`)).toEqual([{ username: 'Cee', role: 'user' }]);
    await as(A); await q(`select admin_update_user('${C}', 'delete')`);
    await db.exec('reset role'); expect(await q(`select * from profiles where id = '${C}'`)).toHaveLength(0);
    await db.exec(`update profiles set role = 'admin' where id = '${B}'`);
  });
  it('deletes an account and all its data', async () => {
    await as(A); await q('select delete_account()');
    await db.exec('reset role');
    for (const t of ['profiles', 'activities', 'activity_logs', 'xp_transactions', 'progress_records'])
      expect(await q(`select * from ${t} where ${t === 'profiles' ? 'id' : 'user_id'} = '${A}'`), t).toHaveLength(0);
  });
});
