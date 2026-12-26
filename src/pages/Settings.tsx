import { useState } from 'react';
import { importBackup, parseBackup } from '../data/import';
import { download, toCsv, toJson } from '../data/export';
import { supabase } from '../data/supabase';
import { DIM_INFO } from '../domain/config';
import { today } from '../domain/dates';
import { DIMS, type Activity, type Dim, type PerDim } from '../domain/types';
import { useStore } from '../ui/store';
import { Targets } from './Reviews';

function ActivityRow({ a }: { a: Activity }) {
  const { backend, act } = useStore();
  const [d, setD] = useState(a);
  const save = (next: Activity, msg: string) => act(() => backend.saveActivity(next), msg);
  return (
    <form className="grid grid-cols-[1fr_1fr_auto_auto] items-center gap-2 border-b border-line pb-2 sm:grid-cols-[1fr_64px_64px_auto_auto] sm:border-0 sm:pb-0" onSubmit={(e) => { e.preventDefault(); save(d, 'Activity saved'); }}>
      <input className="input col-span-4 sm:col-span-1" aria-label="Activity name" required maxLength={80} value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
      <input className="input" aria-label="XP" title="XP" type="number" min={0} max={100} required value={d.xp} onChange={(e) => setD({ ...d, xp: Number(e.target.value) })} />
      <input className="input" aria-label="Times per day" title="Times per day" type="number" min={1} max={24} required value={d.max_per_day} onChange={(e) => setD({ ...d, max_per_day: Number(e.target.value) })} />
      <button className="btn !px-2 text-xs">Save</button>
      <button type="button" className="btn !px-2 text-xs" onClick={() => save({ ...a, archived: !a.archived }, a.archived ? 'Restored' : 'Archived')}>{a.archived ? 'Restore' : 'Archive'}</button>
    </form>
  );
}

export default function Settings() {
  const { data: s, backend, mode, act } = useStore();
  const p = s.profile;
  const [form, setForm] = useState({ username: p.username, bio: p.bio, currency: p.currency, active_days_target: p.active_days_target, money_milestone: p.money_milestone });
  const [thresholds, setThresholds] = useState(p.thresholds.join(', '));
  const [caps, setCaps] = useState<PerDim>(p.daily_caps);
  const [dim, setDim] = useState<Dim>('strength');
  const [custom, setCustom] = useState({ name: '', xp: 10, max_per_day: 1 });
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState('');
  const [importing, setImporting] = useState(false);
  const [imported, setImported] = useState('');

  async function restore(file: File | undefined) {
    if (!file) return;
    setImporting(true); setImported('');
    await act(async () => {
      if (file.size > 5e6) throw new Error('That file is too large.');
      const r = await importBackup(backend, parseBackup(await file.text()));
      setImported(`Imported ${r.added} items. Skipped ${r.skipped} (older than 30 days or over a limit).`);
    });
    setImporting(false);
  }

  const saveThresholds = () => act(async () => {
    const t = thresholds.split(',').map((x) => Number(x.trim()));
    if (t.length < 2 || t.length > 100 || t[0] !== 0 || t.some((v, i) => !Number.isInteger(v) || v > 1e7 || (i > 0 && v <= t[i - 1])))
      throw new Error('Thresholds must be whole numbers, start at 0 and increase.');
    await backend.saveProfile({ thresholds: t });
  }, 'Thresholds saved');

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold">Settings</h1>
      <form className="card grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); act(() => backend.saveProfile(form), 'Profile saved'); }}>
        <h2 className="h2 sm:col-span-2">Profile</h2>
        <label><span className="label">Username</span><input className="input" required maxLength={40} value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} /></label>
        <label><span className="label">Bio</span><input className="input" maxLength={300} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} /></label>
        <label><span className="label">Currency</span><select className="input" value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })}>{['INR', 'USD', 'EUR', 'GBP', 'AED', 'CAD', 'AUD', 'JPY'].map((c) => <option key={c}>{c}</option>)}</select></label>
        <label><span className="label">Target active days per week</span><input className="input" type="number" min={1} max={7} required value={form.active_days_target} onChange={(e) => setForm({ ...form, active_days_target: Number(e.target.value) })} /></label>
        <label><span className="label">Income milestone (for achievement)</span><input className="input" type="number" min={0} required value={form.money_milestone} onChange={(e) => setForm({ ...form, money_milestone: Number(e.target.value) })} /></label>
        <div className="self-end"><button className="btn-primary">Save profile</button></div>
      </form>

      <div className="card space-y-3">
        <h2 className="h2">Activities and XP rewards</h2>
        <div className="flex flex-wrap gap-1">{DIMS.map((d) => <button key={d} className={`btn !py-1 text-xs ${d === dim ? '!border-xp text-xp' : ''}`} onClick={() => setDim(d)}>{DIM_INFO[d].name}</button>)}</div>
        <p className="text-xs text-muted">Columns: name, XP (0–100), times per day.</p>
        {s.activities.filter((a) => a.dimension_id === dim).map((a) => <ActivityRow key={a.id + a.archived} a={a} />)}
        <form className="grid grid-cols-[1fr_1fr_auto] gap-2 border-t border-line pt-3 sm:grid-cols-[1fr_64px_64px_auto]" onSubmit={async (e) => {
          e.preventDefault();
          if (await act(() => backend.saveActivity({ ...custom, dimension_id: dim, archived: false }), 'Activity added')) setCustom({ name: '', xp: 10, max_per_day: 1 });
        }}>
          <input className="input col-span-3 sm:col-span-1" placeholder="New custom activity" required maxLength={80} value={custom.name} onChange={(e) => setCustom({ ...custom, name: e.target.value })} />
          <input className="input" aria-label="XP" type="number" min={0} max={100} required value={custom.xp} onChange={(e) => setCustom({ ...custom, xp: Number(e.target.value) })} />
          <input className="input" aria-label="Times per day" type="number" min={1} max={24} required value={custom.max_per_day} onChange={(e) => setCustom({ ...custom, max_per_day: Number(e.target.value) })} />
          <button className="btn">Add</button>
        </form>
      </div>

      <form className="card space-y-3" onSubmit={(e) => { e.preventDefault(); act(() => backend.saveProfile({ daily_caps: caps }), 'Daily limits saved'); }}>
        <h2 className="h2">Daily XP limits (0–300)</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{DIMS.map((d) => <label key={d}><span className="label">{DIM_INFO[d].name}</span><input className="input" type="number" min={0} max={300} step={1} required value={caps[d]} onChange={(e) => setCaps({ ...caps, [d]: Number(e.target.value) })} /></label>)}</div>
        <button className="btn">Save limits</button>
      </form>

      <Targets label="Default weekly targets" initial={p.weekly_targets} save={(t) => act(() => backend.saveProfile({ weekly_targets: t }), 'Targets saved')} />

      <form className="card space-y-2" onSubmit={(e) => { e.preventDefault(); saveThresholds(); }}>
        <h2 className="h2">Level thresholds</h2>
        <p className="text-xs text-muted">Total XP for level 1, 2, 3… Past the last value, each gap grows by 100. Changing these recalculates levels; XP is untouched.</p>
        <textarea className="input" rows={2} value={thresholds} onChange={(e) => setThresholds(e.target.value)} />
        <button className="btn">Save thresholds</button>
      </form>

      <div className="card space-y-2 text-sm">
        <h2 className="h2">Notifications (in-app only)</h2>
        {([['notify_levelup', 'Celebrate level-ups and achievements'], ['notify_review', 'Show weekly review reminder on Sundays']] as const).map(([k, label]) => (
          <label key={k} className="flex items-center gap-2"><input type="checkbox" className="accent-[#3fcf8e]" checked={p[k]} onChange={(e) => act(() => backend.saveProfile({ [k]: e.target.checked }))} />{label}</label>
        ))}
      </div>

      <div className="card space-y-2">
        <h2 className="h2">Export your data</h2>
        <p className="text-xs text-muted">Includes private financial records and notes.</p>
        <div className="flex gap-2">
          <button className="btn" onClick={() => download(`levelup-${today()}.json`, toJson(s), 'application/json')}>Download JSON</button>
          <button className="btn" onClick={() => download(`levelup-${today()}.csv`, toCsv(s), 'text/csv')}>Download CSV</button>
        </div>
      </div>

      <div className="card space-y-2">
        <h2 className="h2">Import a backup</h2>
        <p className="text-xs text-muted">Use a LEVELUP JSON export, for example to move your demo data into your account. Entries from the last 30 days are added using today's rules. Reviews and settings are not imported.</p>
        <input className="input" type="file" accept=".json,application/json" aria-label="Backup file" disabled={importing} onChange={(e) => { restore(e.target.files?.[0]); e.target.value = ''; }} />
        {(importing || imported) && <p role="status" className="text-sm text-muted">{importing ? 'Importing…' : imported}</p>}
      </div>

      <div className="card space-y-3">
        <h2 className="h2">Account</h2>
        {mode === 'cloud' ? (
          <>
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); act(async () => { const { error } = await supabase!.auth.updateUser({ email }, { emailRedirectTo: location.origin }); if (error) throw error; setEmail(''); }, 'Check your email to confirm the change'); }}>
              <input className="input" type="email" autoComplete="email" required placeholder="New email" value={email} onChange={(e) => setEmail(e.target.value)} />
              <button className="btn shrink-0">Change email</button>
            </form>
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); act(async () => { const { error } = await supabase!.auth.updateUser({ password }); if (error) throw error; setPassword(''); }, 'Password changed'); }}>
              <input className="input" type="password" autoComplete="new-password" minLength={8} required placeholder="New password" value={password} onChange={(e) => setPassword(e.target.value)} />
              <button className="btn shrink-0">Change password</button>
            </form>
            <div className="flex flex-wrap gap-2"><button className="btn" onClick={() => supabase!.auth.signOut()}>Sign out</button><button className="btn" onClick={() => supabase!.auth.signOut({ scope: 'global' })}>Sign out on all devices</button></div>
          </>
        ) : <p className="text-xs text-muted">Local demo mode: data is stored only in this browser, unencrypted, with no sign-in. Clearing site data erases it.</p>}
        <button className="btn !border-red-500/50 text-red-300" onClick={async () => {
          if (prompt('This permanently deletes all your data. Type DELETE to confirm.') !== 'DELETE') return;
          try { await backend.deleteAccount(); location.assign('/'); } catch (e) { alert((e as Error).message); }
        }}>{mode === 'cloud' ? 'Delete account' : 'Erase local data'}</button>
      </div>
    </div>
  );
}
