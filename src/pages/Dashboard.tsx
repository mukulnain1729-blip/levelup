import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { DIM_INFO } from '../domain/config';
import { addDays, today, weekStart } from '../domain/dates';
import { compareWindow } from '../domain/metrics';
import { activeDays, consistency, inRange, levelInfo, liveLogs, longestWeekStreak, overallLevel, xpBetween } from '../domain/rules';
import { DIMS, type Dim, type Snapshot } from '../domain/types';
import { Bar_, ICONS, money, Stat } from '../ui/kit';
import { quickInput, useStore } from '../ui/store';

function indicator(s: Snapshot, d: Dim) {
  const c = compareWindow(s, d, today(), 30).find((x) => x.current !== null);
  if (!c) return 'No measurements yet';
  const v = c.metric.money ? money(c.current!, s.profile.currency) : c.current;
  return `${c.label}: ${v}${c.diff ? ` (${c.diff > 0 ? '▲' : '▼'} ${c.metric.money ? money(Math.abs(c.diff), s.profile.currency) : Math.abs(c.diff)})` : ''}`;
}

export default function Dashboard() {
  const { data: s, logActivity } = useStore();
  const [busy, setBusy] = useState('');
  const from = weekStart(today());
  const logs = liveLogs(s);
  const week = inRange(logs, from, addDays(from, 6));
  const cons = consistency(s, today());
  const total = DIMS.reduce((a, d) => a + s.balances[d], 0);
  const sunday = new Date().getDay() === 0;

  // one-tap: the first available activity of each dimension
  const quick = DIMS.map((d) => s.activities.find((a) => a.dimension_id === d && !a.archived && !a.requires_pr)).filter((a) => !!a);

  return (
    <div className="space-y-4">
      <div><h1 className="text-xl font-semibold">{s.profile.username}</h1><p className="text-sm text-muted">Measure your growth. Earn your progress.</p></div>
      {sunday && s.profile.notify_review && <Link to="/reviews" className="card block !border-xp/40 text-sm">It's Sunday. Your weekly review is ready →</Link>}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <Stat label="Overall level" value={overallLevel(s)} sub="average of six" />
        <Stat label="Total XP" value={total} />
        <Stat label="This week" value={<span className="text-xp">{xpBetween(s, from, addDays(from, 6))}</span>} sub="XP" />
        <Stat label="Consistency" value={cons === null ? '—' : `${cons}%`} sub={`goal ${s.profile.active_days_target} days/week`} />
        <Stat label="Longest streak" value={longestWeekStreak(logs)} sub="active weeks" />
      </div>
      {!logs.length && <div className="card text-sm">Your six dimensions start at level 1. Tap a quick action below, or <Link className="text-xp underline" to="/log">log an activity with details</Link>.</div>}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {DIMS.map((d) => {
          const Icon = ICONS[d], l = levelInfo(s.balances[d], s.profile.thresholds);
          const mine = week.filter((x) => x.dimension_id === d);
          return (
            <Link key={d} to={`/dimension/${d}`} className="card block transition hover:border-muted" aria-label={`${DIM_INFO[d].name} details`}>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 font-medium"><Icon size={18} className="text-xp" />{DIM_INFO[d].name}</span>
                <span className="rounded-md border border-line px-2 py-0.5 text-xs">Lv {l.level}</span>
              </div>
              <div className="mb-1.5 mt-3 flex justify-between text-xs tabular-nums"><span>{s.balances[d]} XP</span><span className="text-muted">{l.remaining} to level {l.level + 1} ({l.next})</span></div>
              <Bar_ pct={l.pct} />
              <div className="mt-3 text-xs text-muted">This week: {mine.length} {mine.length === 1 ? 'activity' : 'activities'} on {activeDays(mine)} {activeDays(mine) === 1 ? 'day' : 'days'} · +{xpBetween(s, from, addDays(from, 6), d)} XP</div>
              <div className="mt-1 truncate text-xs">{indicator(s, d)}</div>
            </Link>
          );
        })}
      </div>
      <section>
        <h2 className="h2">Quick actions (today)</h2>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {quick.map((a) => (
            <button key={a.id} className="btn !justify-start text-left" disabled={busy === a.id}
              onClick={async () => { setBusy(a.id); await logActivity(quickInput(a.id)); setBusy(''); }}>
              <Plus size={14} className="shrink-0 text-xp" /><span className="flex-1">{a.name}</span><span className="text-xs text-muted">{a.xp} XP</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
