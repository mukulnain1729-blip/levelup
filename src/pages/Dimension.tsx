import { ArrowLeft } from 'lucide-react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { DIM_INFO, FIELDS } from '../domain/config';
import { short, today } from '../domain/dates';
import { compareWindow, trend } from '../domain/metrics';
import { levelInfo, liveProgress, personalRecords } from '../domain/rules';
import { DIMS } from '../domain/types';
import { Bar_, Chart, Comparisons, Empty, ICONS, Stat } from '../ui/kit';
import { useStore } from '../ui/store';

export default function Dimension() {
  const { data: s, backend, act } = useStore();
  const dim = DIMS.find((d) => d === useParams().dim);
  if (!dim) return <Navigate to="/" replace />;
  const Icon = ICONS[dim], l = levelInfo(s.balances[dim], s.profile.thresholds);
  const records = liveProgress(s).filter((p) => p.dimension_id === dim).sort((a, b) => b.occurred_on.localeCompare(a.occurred_on)).slice(0, 20);
  const txs = s.txs.filter((t) => t.dimension_id === dim).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 30);
  const prs = dim === 'strength' ? personalRecords(s.progress).reverse().slice(0, 8) : [];
  const label = (k: string) => FIELDS[dim].find((f) => f.key === k)?.label ?? k;

  return (
    <div className="space-y-4">
      <Link to="/" className="inline-flex items-center gap-1 text-sm text-muted"><ArrowLeft size={14} />Dashboard</Link>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h1 className="flex items-center gap-2 text-xl font-semibold"><Icon className="text-xp" />{DIM_INFO[dim].name}</h1><p className="text-sm text-muted">{DIM_INFO[dim].description}</p></div>
        <Link to={`/log?dim=${dim}`} className="btn-primary">Log activity</Link>
      </div>
      <div className="card space-y-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="Level" value={l.level} /><Stat label="XP in this level" value={`${l.into}/${l.need}`} />
          <Stat label="XP to next level" value={l.remaining} /><Stat label="Total XP" value={s.balances[dim]} />
        </div>
        <Bar_ pct={l.pct} /><p className="text-xs text-muted">{l.pct}% of the way to level {l.level + 1}</p>
      </div>
      <div className="card"><h2 className="h2">Actual progress: last 30 days vs previous 30</h2><Comparisons rows={compareWindow(s, dim, today(), 30)} currency={s.profile.currency} /></div>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {trend(s, dim, '0000-01-01', today()).map((t) => <Chart key={t.label} title={t.label} name={t.label} type="line" data={t.points.map((p) => ({ label: short(p.date), value: p.value }))} />)}
      </div>
      {dim === 'strength' && (
        <div className="card"><h2 className="h2">Personal records</h2>
          {!prs.length ? <Empty>Log the same exercise twice and beat it to set your first record.</Empty>
            : <ul className="text-sm">{prs.map((p) => <li key={p.id} className="border-t border-line py-1.5">{String(p.data.exercise)}: {Number(p.data.weight ?? 0)} kg × {Number(p.data.reps ?? 0)} <span className="text-muted">· {short(p.occurred_on)}</span></li>)}</ul>}
        </div>
      )}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="card"><h2 className="h2">Progress records{dim === 'money' && ' (private)'}</h2>
          {!records.length && <Empty>Add measurements when you log an activity.</Empty>}
          <ul>{records.map((r) => (
            <li key={r.id} className="flex gap-2 border-t border-line py-2 text-xs">
              <span className="w-14 shrink-0 text-muted">{short(r.occurred_on)}</span>
              <span className="min-w-0 flex-1 break-words">{Object.entries(r.data).map(([k, v]) => `${label(k)}: ${k === 'followed' ? (Number(v) ? 'Yes' : 'Not today') : v}`).join(' · ')}</span>
              <button className="text-muted underline" onClick={() => { if (confirm('Remove this measurement?')) act(() => backend.voidProgress(r.id), 'Measurement removed'); }}>Remove</button>
            </li>
          ))}</ul>
        </div>
        <div className="card"><h2 className="h2">XP history</h2>
          {!txs.length && <Empty>No XP yet.</Empty>}
          <ul>{txs.map((t) => (
            <li key={t.id} className="flex justify-between gap-2 border-t border-line py-2 text-xs">
              <span>{t.description}<span className="block text-muted">{short(t.occurred_on)} · recorded {new Date(t.created_at).toLocaleString()}</span></span>
              <span className={t.amount > 0 ? 'text-xp' : 'text-amber-400'}>{t.amount > 0 ? '+' : ''}{t.amount}</span>
            </li>
          ))}</ul>
        </div>
      </div>
    </div>
  );
}
