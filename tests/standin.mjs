// Test-only stand-in for Supabase Auth + REST, backed by PGlite running the real migrations. Never deploy this.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';

// match PostgREST: dates as YYYY-MM-DD strings, numerics as numbers
const db = new PGlite({ parsers: { 1082: (v) => v, 1700: Number, 20: Number } });
await db.exec(`create role anon; create role authenticated;
  create schema auth; create table auth.users (id uuid primary key, email text unique, password text, raw_user_meta_data jsonb default '{}', created_at timestamptz default now(), last_sign_in_at timestamptz);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.sub', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;`);
for (const f of ['0001_levelup', '0002_accounts_admin']) await db.exec(readFileSync(`supabase/migrations/${f}.sql`, 'utf8'));

let chain = Promise.resolve();
const locked = (fn) => (chain = chain.catch(() => {}).then(fn));
const asUser = (sub, fn) => locked(async () => {
  await db.exec(`reset role; select set_config('request.sub', '${sub ?? ''}', false); set role ${sub ? 'authenticated' : 'anon'}`);
  try { return await fn(); } finally { await db.exec('reset role'); }
});
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const session = (u) => {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const user = { id: u.id, email: u.email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: u.raw_user_meta_data, created_at: u.created_at };
  return { access_token: `${b64({ alg: 'HS256' })}.${b64({ sub: u.id, exp, role: 'authenticated' })}.x`, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: u.id, user };
};
const ident = (s) => { if (!/^[a-z_0-9]+$/.test(s)) throw new Error('bad identifier'); return s; };
const val = (v) => (v !== null && typeof v === 'object' && !Array.isArray(v) ? JSON.stringify(v) : v);

createServer(async (req, res) => {
  const send = (code, body) => {
    res.writeHead(code, { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'content-type': 'application/json' });
    res.end(body === undefined ? '' : JSON.stringify(body));
  };
  if (req.method === 'OPTIONS') return send(204);
  const url = new URL(req.url, 'http://x');
  let raw = ''; for await (const c of req) raw += c;
  const body = raw ? JSON.parse(raw) : {};
  let sub = null;
  try { sub = JSON.parse(Buffer.from(req.headers.authorization.split('.')[1], 'base64url')).sub ?? null; } catch { /* anon */ }
  try {
    const p = url.pathname;
    if (p === '/auth/v1/signup') {
      const u = await locked(async () => (await db.query('insert into auth.users (id,email,password,raw_user_meta_data,last_sign_in_at) values ($1,$2,$3,$4,now()) returning *', [randomUUID(), body.email, body.password, JSON.stringify(body.data ?? {})])).rows[0]);
      return send(200, session(u));
    }
    if (p === '/auth/v1/token') {
      const u = await locked(async () => (await db.query('update auth.users set last_sign_in_at = now() where (email=$1 and password=$2) or id::text=$3 returning *', [body.email ?? '', body.password ?? '', body.refresh_token ?? ''])).rows[0]);
      return u ? send(200, session(u)) : send(400, { code: 'invalid_credentials', msg: 'Invalid login credentials' });
    }
    if (p === '/auth/v1/logout') return send(204);
    if (p.startsWith('/auth/v1/')) {
      const u = await locked(async () => (await db.query('select * from auth.users where id=$1', [sub])).rows[0]);
      return u ? send(200, session(u).user) : send(401, { msg: 'no session' });
    }
    if (p.startsWith('/rest/v1/rpc/')) {
      const fn = ident(p.split('/').pop()), keys = Object.keys(body).map(ident);
      const sql = `select * from public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(',')})`;
      const { rows, fields } = await asUser(sub, () => db.query(sql, keys.map((k) => val(body[k]))));
      const scalar = fields.length === 1 && fields[0].name === fn;
      return send(200, scalar ? rows[0]?.[fn] ?? null : rows);
    }
    const table = ident(p.split('/').pop());
    const filters = [...url.searchParams].filter(([, v]) => v.startsWith('eq.'));
    const where = (from) => (filters.length ? ' where ' + filters.map(([k], i) => `${ident(k)} = $${from + i}`).join(' and ') : '');
    const args = filters.map(([, v]) => v.slice(3));
    if (req.method === 'GET') {
      const order = url.searchParams.get('order');
      const sql = `select * from public.${table}${where(1)}${order ? ' order by ' + order.split(',').map((o) => ident(o.split('.')[0])).join(',') : ''} limit ${Number(url.searchParams.get('limit') ?? 1000)} offset ${Number(url.searchParams.get('offset') ?? 0)}`;
      const { rows } = await asUser(sub, () => db.query(sql, args));
      return send(200, req.headers.accept?.includes('vnd.pgrst.object') ? rows[0] : rows);
    }
    if (req.method === 'PATCH') {
      const keys = Object.keys(body).map(ident);
      await asUser(sub, () => db.query(`update public.${table} set ${keys.map((k, i) => `${k}=$${i + 1}`)}${where(keys.length + 1)}`, [...keys.map((k) => val(body[k])), ...args]));
      return send(204);
    }
    const rows = [body].flat(), keys = Object.keys(rows[0]).map(ident), conflict = url.searchParams.get('on_conflict');
    const upsert = conflict ? ` on conflict (${conflict.split(',').map(ident)}) do update set ${keys.map((k) => `${k}=excluded.${k}`)}` : '';
    await asUser(sub, async () => { for (const r of rows) await db.query(`insert into public.${table} (${keys}) values (${keys.map((_, i) => `$${i + 1}`)})${upsert}`, keys.map((k) => val(r[k]))); });
    return send(201);
  } catch (e) { send(400, { message: e.message, msg: e.message }); }
}).listen(54321, () => console.log('stand-in on :54321'));
globalThis.db = db;
// first account to ask becomes admin (test convenience)
createServer(async (_q, res) => { await locked(() => db.exec(`update public.profiles set role='admin' where id = (select id from auth.users where email='admin@x.test')`)); res.end('ok'); }).listen(54322);
