import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { DIM_INFO } from '../domain/config';
import { addDays, short, today } from '../domain/dates';
import { levelInfo, liveLogs } from '../domain/rules';
import { DIMS, type Data, type Dim, type Log } from '../domain/types';
import { Bar_, Empty, ICONS, Measurements, toData } from '../ui/kit';
import { useStore } from '../ui/store';

export default function LogPage() {
  const { data: s, backend, act, logActivity } = useStore();
  const [params] = useSearchParams();
  const initial = DIMS.find((d) => d === params.get('dim')) ?? 'strength';
  const [dim, setDim] = useState<Dim>(initial);
  const [activity, setActivity] = useState('');
  const [date, setDate] = useState(today());
  const [notes, setNotes] = useState('');
  const [m, setM] = useState<Data>({});
  const [editing, setEditing] = useState<Log | null>(null);
  const [busy, setBusy] = useState(false);
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());

  const options = s.activities.filter((a) => a.dimension_id === dim && !a.archived);
  const selected = options.find((a) => a.id === activity) ?? options[0];
  const l = levelInfo(s.balances[dim], s.profile.thresholds);
  const reset = () => { setEditing(null); setNotes(''); setM({}); setDate(today()); setRequestId(crypto.randomUUID()); };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || busy) return;
    setBusy(true);
    const ok = await logActivity({ activity_id: selected.id, occurred_on: date, notes, data: toData(dim, m), request_id: requestId, replaces: editing?.id });
    if (ok) reset();
    setBusy(false);
  }

  function edit(log: Log) {
    const p = s.progress.find((x) => x.log_id === log.id);
    const values: Data = { ...p?.data };
    if (values.followed !== undefined) values.followed = Boolean(values.followed);
    setDim(log.dimension_id); setActivity(log.activity_id); setDate(log.occurred_on); setNotes(log.notes); setM(values); setEditing(log);
    setRequestId(crypto.randomUUID()); window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const recent = [...liveLogs(s)].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 15);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <form onSubmit={submit} className="card space-y-4">
        <h1 className="text-lg font-semibold">{editing ? 'Edit entry' : 'Log activity'}</h1>
        <div className="grid grid-cols-3 gap-2">
          {DIMS.map((d) => { const Icon = ICONS[d]; return (
            <button type="button" key={d} aria-pressed={d === dim} onClick={() => { setDim(d); setActivity(''); setM({}); }}
              className={`btn flex-col !gap-1 !px-1 text-xs ${d === dim ? '!border-xp text-xp' : ''}`}><Icon size={18} />{DIM_INFO[d].name}</button>
          ); })}
        </div>
        <div><div className="mb-1 flex justify-between text-xs text-muted"><span>Level {l.level} · {l.into}/{l.need} XP</span><span>{l.pct}%</span></div><Bar_ pct={l.pct} /></div>
        {!selected ? <Empty>No activities here. Add one in Settings.</Empty> : (
          <>
            <label className="block"><span className="label">Activity</span>
              <select className="input" value={selected.id} onChange={(e) => setActivity(e.target.value)}>
                {options.map((a) => <option key={a.id} value={a.id}>{a.name} (+{a.xp} XP)</option>)}
              </select>
            </label>
            {selected.requires_pr && <p className="text-xs text-muted">Enter exercise, weight and reps below. They must beat your earlier entries.</p>}
            {dim === 'impulse' && <p className="text-xs text-muted">This is about acting intentionally. Urges and sexual thoughts are normal and are not failures. A check-in earns XP whatever your answer.</p>}
            {dim === 'fight' || dim === 'strength' ? <p className="text-xs text-muted">Rest days are part of training. Don't log through pain or injury for XP.</p> : null}
            <label className="block"><span className="label">Date</span><input className="input" type="date" required value={date} max={today()} min={addDays(today(), -30)} onChange={(e) => setDate(e.target.value)} /></label>
            <label className="block"><span className="label">Notes (optional)</span><textarea className="input" rows={2} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
            <details key={dim + (editing?.id ?? '')} open={selected.requires_pr || !!editing || dim === 'impulse'}>
              <summary className="cursor-pointer text-sm text-muted">Measurements (optional)</summary>
              <div className="mt-3"><Measurements dim={dim} value={m} onChange={setM} /></div>
            </details>
            <div className="flex gap-2">
              <button className="btn-primary flex-1" disabled={busy}>{editing ? 'Save changes' : 'Log activity'}</button>
              {editing && <button type="button" className="btn" onClick={reset}>Cancel</button>}
              {!editing && toData(dim, m) && <button type="button" className="btn" onClick={async () => { if (await act(() => backend.addProgress(dim, date, toData(dim, m)!), 'Measurement saved (no XP)')) reset(); }}>Measurement only</button>}
            </div>
          </>
        )}
      </form>
      <section className="card">
        <h2 className="h2">Recent entries</h2>
        {!recent.length && <Empty>Your entries will appear here.</Empty>}
        <ul className="divide-y divide-line">
          {recent.map((x) => (
            <li key={x.id} className="flex items-center gap-2 py-2 text-sm">
              <div className="min-w-0 flex-1"><div className="truncate">{x.activity_name}</div><div className="truncate text-xs text-muted">{DIM_INFO[x.dimension_id].name} · {short(x.occurred_on)}{x.notes && ` · ${x.notes}`}</div></div>
              <span className="text-xs text-xp">+{x.xp_awarded}</span>
              <button className="btn !px-2 !py-1 text-xs" onClick={() => edit(x)}>Edit</button>
              <button className="btn !px-2 !py-1 text-xs" onClick={() => { if (confirm('Delete this entry? Its XP is reversed and the correction stays in your history.')) act(() => backend.voidLog(x.id), 'Entry deleted'); }}>Delete</button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
