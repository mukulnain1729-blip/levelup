import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { ACHIEVEMENTS, DIM_INFO, per } from '../domain/config';
import { addDays, addMonths, monthEnd, monthOf, short, today, weekStart } from '../domain/dates';
import { comparePeriods } from '../domain/metrics';
import { activeDays, consistency, inRange, levelInfo, liveLogs, personalRecords, xpBetween } from '../domain/rules';
import { DIMS, type Dim, type PerDim, type Snapshot, type WeeklyReview } from '../domain/types';
import { Bar_, Chart, Comparisons, Empty, Stat } from '../ui/kit';
import { useStore } from '../ui/store';

/** Strongest and most neglected by XP in the period; null when nothing or everything ties. */
function extremes(s: Snapshot, from: string, to: string) {
  const xp = DIMS.map((d) => [d, xpBetween(s, from, to, d)] as const).sort((a, b) => b[1] - a[1]);
  const name = (d: Dim) => DIM_INFO[d].name;
  const low = xp[xp.length - 1][1];
  const lows = xp.filter((x) => x[1] === low);
  return {
    best: xp[0][1] > 0 ? name(xp[0][0]) : '—',
    worst: xp[0][1] === low ? '—' : name(lows[0][0]) + (lows.length > 1 ? ` +${lows.length - 1} more` : ''),
  };
}
const Stepper = ({ label, back, next, nextDisabled }: { label: string; back: () => void; next: () => void; nextDisabled: boolean }) => (
  <div className="flex items-center gap-2"><button className="btn !p-2" aria-label="Previous" onClick={back}><ChevronLeft size={16} /></button><span className="text-sm">{label}</span><button className="btn !p-2" aria-label="Next" onClick={next} disabled={nextDisabled}><ChevronRight size={16} /></button></div>
);
function Actual({ s, from, to, pf, pt }: { s: Snapshot; from: string; to: string; pf: string; pt: string }) {
  const sections = DIMS.map((d) => ({ d, rows: comparePeriods(s, d, from, to, pf, pt) })).filter((x) => x.rows.length);
  return (
    <div className="card space-y-4"><h2 className="h2">Actual performance vs previous period</h2>
      {!sections.length && <Empty>No measurements to compare.</Empty>}
      {sections.map((x) => <div key={x.d}><h3 className="mb-1 text-xs font-medium text-xp">{DIM_INFO[x.d].name}</h3><Comparisons rows={x.rows} currency={s.profile.currency} /></div>)}
    </div>
  );
}

function Weekly() {
  const { data: s, backend, act } = useStore();
  const [w, setW] = useState(weekStart(today()));
  const end = addDays(w, 6), pw = addDays(w, -7), pe = addDays(w, -1);
  const logs = inRange(liveLogs(s), w, end);
  const xp = xpBetween(s, w, end), prev = xpBetween(s, pw, pe);
  const prs = inRange(personalRecords(s.progress), w, end);
  const { best, worst } = extremes(s, w, end);
  const days = activeDays(logs);
  const targetFor = (week: string, d: Dim) => s.targets.find((t) => t.week_start === week && t.dimension_id === d)?.xp ?? s.profile.weekly_targets[d];
  const next = addDays(w, 7);

  return (
    <div className="space-y-4">
      <Stepper label={`${short(w)} – ${short(end)}`} back={() => setW(pw)} next={() => setW(next)} nextDisabled={w >= weekStart(today())} />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="XP earned" value={<span className="text-xp">{xp}</span>} sub={`previous week ${prev} (${xp >= prev ? '+' : ''}${xp - prev})`} />
        <Stat label="Activities" value={logs.length} sub={`previous week ${inRange(liveLogs(s), pw, pe).length}`} />
        <Stat label="Consistency" value={`${Math.min(100, Math.round((days / s.profile.active_days_target) * 100))}%`} sub={`${days} of ${s.profile.active_days_target} target days`} />
        <Stat label="Personal records" value={prs.length} />
        <Stat label="Strongest" value={<span className="text-base">{best}</span>} /><Stat label="Most neglected" value={<span className="text-base">{worst}</span>} />
      </div>
      <div className="card space-y-3"><h2 className="h2">XP by dimension against target</h2>
        {DIMS.map((d) => { const v = xpBetween(s, w, end, d), t = targetFor(w, d); return (
          <div key={d}><div className="mb-1 flex justify-between text-xs"><span>{DIM_INFO[d].name}</span><span className="text-muted">{v} / {t} XP (previous {xpBetween(s, pw, pe, d)})</span></div><Bar_ pct={t ? Math.max(0, Math.min(100, (v / t) * 100)) : 0} /></div>
        ); })}
      </div>
      <Actual s={s} from={w} to={end} pf={pw} pt={pe} />
      {!!prs.length && <div className="card text-sm"><h2 className="h2">Records this week</h2>{prs.map((p) => <div key={p.id}>{String(p.data.exercise)}: {Number(p.data.weight ?? 0)} kg × {Number(p.data.reps ?? 0)}</div>)}</div>}
      <Reflection key={w} week={w} saved={s.weekly.find((r) => r.week_start === w)} />
      <Targets key={'t' + w} label={`Targets for week of ${short(next)}`} initial={Object.fromEntries(DIMS.map((d) => [d, targetFor(next, d)])) as PerDim}
        save={(t) => act(() => backend.saveTargets(next, t), 'Targets saved')} />
    </div>
  );
}

function Reflection({ week, saved }: { week: string; saved?: WeeklyReview }) {
  const { backend, act } = useStore();
  const [r, setR] = useState({ achievement: saved?.achievement ?? '', weakness: saved?.weakness ?? '', lesson: saved?.lesson ?? '', improve: saved?.improve ?? '' });
  const fields = [['achievement', 'Biggest achievement'], ['weakness', 'Biggest weakness'], ['lesson', 'Main lesson'], ['improve', 'What needs improvement next week']] as const;
  return (
    <form className="card space-y-3" onSubmit={(e) => { e.preventDefault(); act(() => backend.saveWeekly({ week_start: week, ...r }), 'Review saved'); }}>
      <h2 className="h2">Reflection (all optional)</h2>
      {fields.map(([k, label]) => <label key={k} className="block"><span className="label">{label}</span><textarea className="input" rows={2} maxLength={1000} value={r[k]} onChange={(e) => setR({ ...r, [k]: e.target.value })} /></label>)}
      <button className="btn-primary">Save review</button>
    </form>
  );
}

export function Targets({ label, initial, save }: { label: string; initial: PerDim; save: (t: PerDim) => void }) {
  const [t, setT] = useState<PerDim>({ ...per(0), ...initial });
  return (
    <form className="card space-y-3" onSubmit={(e) => { e.preventDefault(); save(t); }}>
      <h2 className="h2">{label}</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{DIMS.map((d) => <label key={d}><span className="label">{DIM_INFO[d].name} (XP)</span><input className="input" type="number" min={0} max={5000} step={1} required value={t[d]} onChange={(e) => setT({ ...t, [d]: Number(e.target.value) })} /></label>)}</div>
      <button className="btn">Save targets</button>
    </form>
  );
}

function Monthly() {
  const { data: s, backend, act } = useStore();
  const [m, setM] = useState(monthOf(today()));
  const from = m + '-01', to = monthEnd(m), pm = addMonths(m, -1), pf = pm + '-01', pt = monthEnd(pm);
  const upTo = to > today() ? today() : to;
  const xp = xpBetween(s, from, to), { best, worst } = extremes(s, from, to);
  const cons = consistency(s, upTo, Number(upTo.slice(8))), pcons = consistency(s, pt, Number(pt.slice(8)));
  const unlocks = s.unlocks.filter((u) => new Date(u.unlocked_at).toLocaleDateString('en-CA').startsWith(m));
  const lv = (d: Dim, date: string) => levelInfo(xpBetween(s, '0000-01-01', date, d), s.profile.thresholds).level;
  const history = Array.from({ length: 6 }, (_, i) => addMonths(m, i - 5));
  const [notes, setNotes] = useState<Record<string, string>>({});
  const value = notes[m] ?? s.monthly.find((x) => x.month === m)?.notes ?? '';

  return (
    <div className="space-y-4">
      <Stepper label={new Date(from + 'T00:00').toLocaleDateString(undefined, { month: 'long', year: 'numeric' })} back={() => setM(pm)} next={() => setM(addMonths(m, 1))} nextDisabled={m >= monthOf(today())} />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="XP earned" value={<span className="text-xp">{xp}</span>} sub={`previous month ${xpBetween(s, pf, pt)}`} />
        <Stat label="Consistency" value={cons === null ? '—' : `${cons}%`} sub={pcons === null ? 'no earlier data' : `previous month ${pcons}%`} />
        <Stat label="Best dimension" value={<span className="text-base">{best}</span>} /><Stat label="Most neglected" value={<span className="text-base">{worst}</span>} />
      </div>
      <div className="card text-sm"><h2 className="h2">Level changes</h2>
        {DIMS.map((d) => <div key={d} className="flex justify-between border-t border-line py-1.5"><span>{DIM_INFO[d].name}</span><span className={lv(d, to) > lv(d, pt) ? 'text-xp' : 'text-muted'}>Lv {lv(d, pt)} → {lv(d, to)}</span></div>)}
      </div>
      <div className="card text-sm"><h2 className="h2">Milestones</h2>
        {!unlocks.length ? <Empty>No achievements unlocked this month.</Empty> : unlocks.map((u) => <div key={u.achievement_id}>{ACHIEVEMENTS.find((a) => a.id === u.achievement_id)?.name}</div>)}
      </div>
      <Actual s={s} from={from} to={to} pf={pf} pt={pt} />
      <Chart title="Historical comparison (XP, six months)" data={history.map((x) => ({ label: x, value: xpBetween(s, x + '-01', monthEnd(x)) }))} />
      <form className="card space-y-2" onSubmit={(e) => { e.preventDefault(); act(() => backend.saveMonthly({ month: m, notes: value }), 'Notes saved'); }}>
        <label><span className="label">Notes for this month (optional)</span><textarea className="input" rows={3} maxLength={2000} value={value} onChange={(e) => setNotes({ ...notes, [m]: e.target.value })} /></label>
        <button className="btn">Save notes</button>
      </form>
    </div>
  );
}

export default function Reviews() {
  const [tab, setTab] = useState<'week' | 'month'>('week');
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between"><h1 className="text-lg font-semibold">Reviews</h1>
        <div className="flex gap-1">{(['week', 'month'] as const).map((t) => <button key={t} className={`btn !py-1 ${tab === t ? '!border-xp text-xp' : ''}`} onClick={() => setTab(t)}>{t === 'week' ? 'Weekly' : 'Monthly'}</button>)}</div>
      </div>
      {tab === 'week' ? <Weekly /> : <Monthly />}
    </div>
  );
}
