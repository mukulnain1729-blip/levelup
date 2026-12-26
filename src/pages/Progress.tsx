import { useState } from 'react';
import { DIM_INFO } from '../domain/config';
import { addDays, addMonths, monthEnd, monthOf, range, short, today, weekStart } from '../domain/dates';
import { compareWindow, trend } from '../domain/metrics';
import { activeDays, inRange, levelInfo, liveLogs, liveProgress, xpBetween } from '../domain/rules';
import { DIMS, type Dim, type Snapshot } from '../domain/types';
import { Chart, Comparisons, Empty } from '../ui/kit';
import { useStore } from '../ui/store';

function Heatmap({ s, from, to }: { s: Snapshot; from: string; to: string }) {
  const counts = new Map<string, number>();
  for (const l of liveLogs(s)) counts.set(l.occurred_on, (counts.get(l.occurred_on) ?? 0) + 1);
  const shade = ['#22252a', '#14503a', '#1f7a56', '#2ea572', '#3fcf8e'];
  return (
    <div className="card">
      <h3 className="h2">Activity heatmap</h3>
      <div className="grid w-max max-w-full grid-flow-col grid-rows-7 gap-[3px] overflow-x-auto pb-1">
        {range(weekStart(from), to).map((d) => <div key={d} title={`${short(d)}: ${counts.get(d) ?? 0} activities`} className="size-3 rounded-[3px]" style={{ background: shade[Math.min(4, counts.get(d) ?? 0)] }} />)}
      </div>
    </div>
  );
}

export default function Progress() {
  const { data: s } = useStore();
  const [days, setDays] = useState<number | null>(30);
  const [dim, setDim] = useState<Dim>('strength');
  const to = today();
  const dates = [...s.txs.map((t) => t.occurred_on), ...liveProgress(s).map((p) => p.occurred_on), to].sort();
  const from = days ? addDays(to, 1 - days) : dates[0];
  const span = range(from, to);
  const weeks = [...new Set(span.map(weekStart))];
  const months = [...new Set(span.map(monthOf))];
  while (months.length < 3) months.unshift(addMonths(months[0], -1));

  let total = xpBetween(s, '0000-01-01', addDays(from, -1));
  const cumulative = span.map((d) => ({ label: short(d), value: (total += xpBetween(s, d, d)) }));
  let dimXp = xpBetween(s, '0000-01-01', addDays(from, -1), dim);
  const levels = span.map((d) => ({ label: short(d), value: levelInfo((dimXp += xpBetween(s, d, d, dim)), s.profile.thresholds).level }));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-semibold">Progress</h1>
        <div className="flex gap-1">{[7, 30, 90, null].map((n) => <button key={String(n)} aria-pressed={days === n} className={`btn !py-1 ${days === n ? '!border-xp text-xp' : ''}`} onClick={() => setDays(n)}>{n ? `${n}d` : 'All'}</button>)}</div>
      </div>
      {!s.txs.length && <div className="card"><Empty>Charts fill in once you log your first activity.</Empty></div>}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Chart title="Total XP over time" type="line" data={cumulative} />
        <Chart title="XP by dimension (selected period)" name="XP" data={DIMS.map((d) => ({ label: DIM_INFO[d].name.split(' ')[0], value: xpBetween(s, from, to, d) }))} />
        <Chart title="Weekly XP" data={weeks.map((w) => ({ label: short(w), value: xpBetween(s, w, addDays(w, 6)) }))} />
        <Chart title="Monthly XP" data={months.map((m) => ({ label: m, value: xpBetween(s, m + '-01', monthEnd(m)) }))} />
        <Chart title="Consistency (active days per week)" name="Days" type="line" data={weeks.map((w) => ({ label: short(w), value: activeDays(inRange(liveLogs(s), w, addDays(w, 6))) }))} />
        <Heatmap s={s} from={days && days > 90 ? from : addDays(to, -Math.max(90, days ?? span.length))} to={to} />
      </div>
      <div className="flex flex-wrap gap-1">{DIMS.map((d) => <button key={d} className={`btn !py-1 text-xs ${d === dim ? '!border-xp text-xp' : ''}`} onClick={() => setDim(d)}>{DIM_INFO[d].name}</button>)}</div>
      <div className="card"><h3 className="h2">{DIM_INFO[dim].name}: actual performance {days ? `(last ${days} days vs the ${days} before)` : '(latest entry vs first)'}</h3><Comparisons rows={compareWindow(s, dim, to, days)} currency={s.profile.currency} /></div>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Chart title={`${DIM_INFO[dim].name}: level history`} name="Level" type="line" data={levels} />
        {trend(s, dim, from, to).map((t) => <Chart key={t.label} title={t.label} name={t.label} type="line" data={t.points.map((p) => ({ label: short(p.date), value: p.value }))} />)}
      </div>
    </div>
  );
}
