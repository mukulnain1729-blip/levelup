import { useCallback, useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { adminStats, adminUpdate, adminUsers, getSettings, saveSettings, type AdminUser, type AppSettings, type Stats } from '../data/admin';
import { Empty, Stat } from '../ui/kit';
import { useStore } from '../ui/store';

export default function Admin() {
  const { data, mode, act } = useStore();
  const [stats, setStats] = useState<Stats | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState('');
  const allowed = mode === 'cloud' && data.profile.role === 'admin';

  const load = useCallback(async () => {
    try {
      const [s, u] = await Promise.all([adminStats(), adminUsers(search, offset)]);
      setStats(s); setUsers(u); setError('');
    } catch (e) { setError((e as Error).message); }
  }, [search, offset]);
  useEffect(() => { if (allowed) load(); }, [allowed, load]);
  useEffect(() => { if (allowed) getSettings().then(setSettings).catch((e) => setError(e.message)); }, [allowed]);

  if (!allowed) return <Navigate to="/" replace />;
  const total = Number(users[0]?.total ?? 0);
  const run = async (u: AdminUser, action: string, label: string) => {
    if (action === 'delete') { if (prompt(`Permanently delete ${u.email} and all their data? Type their email to confirm.`) !== u.email) return; }
    else if (!confirm(`${label}: ${u.email}?`)) return;
    if (await act(() => adminUpdate(u.id, action), 'Done')) load();
  };

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold">Admin</h1>
      {error && <p role="alert" className="card !border-red-500/50 text-sm text-red-300">{error}</p>}
      {stats && <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <Stat label="Users" value={stats.users} /><Stat label="New (7 days)" value={stats.new_7d} /><Stat label="Active (7 days)" value={stats.active_7d} />
        <Stat label="Suspended" value={stats.suspended} /><Stat label="Entries" value={stats.entries} />
      </div>}
      {settings && (
        <form className="card space-y-3" onSubmit={(e) => { e.preventDefault(); act(() => saveSettings(settings), 'App settings saved'); }}>
          <h2 className="h2">App</h2>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={settings.registration_open} onChange={(e) => setSettings({ ...settings, registration_open: e.target.checked })} />Allow new registrations</label>
          <label className="block"><span className="label">Announcement shown to everyone (blank to hide)</span><input className="input" maxLength={300} value={settings.announcement} onChange={(e) => setSettings({ ...settings, announcement: e.target.value })} /></label>
          <button className="btn">Save app settings</button>
        </form>
      )}
      <div className="card space-y-3">
        <h2 className="h2">Users</h2>
        <input className="input" type="search" placeholder="Search email or username" aria-label="Search users" value={search} onChange={(e) => { setSearch(e.target.value); setOffset(0); }} />
        {!users.length && <Empty>No users found.</Empty>}
        <ul className="divide-y divide-line">
          {users.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center gap-2 py-3 text-sm">
              <div className="min-w-0 flex-1 basis-56">
                <div className="truncate">{u.username || '—'} {u.role === 'admin' && <span className="text-xs text-xp">admin</span>} {u.suspended && <span className="text-xs text-amber-400">suspended</span>}</div>
                <div className="truncate text-xs text-muted">{u.email}</div>
                <div className="text-xs text-muted">Joined {new Date(u.joined).toLocaleDateString()} · last sign-in {u.last_sign_in ? new Date(u.last_sign_in).toLocaleDateString() : 'never'} · {u.entries} entries</div>
              </div>
              {u.id === data.profile.id ? <span className="text-xs text-muted">You</span> : (
                <div className="flex gap-1">
                  <button className="btn !px-2 !py-1 text-xs" onClick={() => run(u, u.suspended ? 'restore' : 'suspend', u.suspended ? 'Restore' : 'Suspend')}>{u.suspended ? 'Restore' : 'Suspend'}</button>
                  <button className="btn !px-2 !py-1 text-xs" onClick={() => run(u, u.role === 'admin' ? 'remove_admin' : 'make_admin', u.role === 'admin' ? 'Remove admin' : 'Make admin')}>{u.role === 'admin' ? 'Remove admin' : 'Make admin'}</button>
                  <button className="btn !px-2 !py-1 text-xs text-red-300" onClick={() => run(u, 'delete', 'Delete')}>Delete</button>
                </div>
              )}
            </li>
          ))}
        </ul>
        {total > 25 && <div className="flex items-center justify-between text-xs">
          <button className="btn" disabled={!offset} onClick={() => setOffset(offset - 25)}>Previous</button>
          <span className="text-muted">{offset + 1}–{offset + users.length} of {total}</span>
          <button className="btn" disabled={offset + 25 >= total} onClick={() => setOffset(offset + 25)}>Next</button>
        </div>}
      </div>
    </div>
  );
}
