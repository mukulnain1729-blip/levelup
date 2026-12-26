import { BookOpen, Brain, Dumbbell, ShieldCheck, Swords, Wallet } from 'lucide-react';
import type { ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Comparison } from '../domain/metrics';
import { FIELDS } from '../domain/config';
import type { Data, Dim } from '../domain/types';

export const ICONS = { strength: Dumbbell, studies: BookOpen, thinking: Brain, impulse: ShieldCheck, fight: Swords, money: Wallet };

export const Bar_ = ({ pct }: { pct: number }) => (
  <div className="h-1.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
    <div className="h-full rounded-full bg-xp transition-all duration-700" style={{ width: `${pct}%` }} />
  </div>
);

export const Stat = ({ label, value, sub }: { label: string; value: ReactNode; sub?: string }) => (
  <div className="card !p-3"><div className="text-xs text-muted">{label}</div><div className="mt-1 text-xl font-semibold tabular-nums">{value}</div>{sub && <div className="text-xs text-muted">{sub}</div>}</div>
);
export const Empty = ({ children }: { children: ReactNode }) => <p className="py-4 text-center text-sm text-muted">{children}</p>;

export const money = (n: number, currency: string) => new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 0 }).format(n);

export function Comparisons({ rows, currency }: { rows: Comparison[]; currency: string }) {
  if (!rows.length) return <Empty>No measurements in this period yet.</Empty>;
  const show = (c: Comparison, v: number | null) => (v === null ? '—' : c.metric.money ? money(v, currency) : v);
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm tabular-nums">
        <thead><tr className="text-left text-xs text-muted"><th className="font-normal">Measure</th><th className="px-2 font-normal">Previous</th><th className="px-2 font-normal">Current</th><th className="font-normal">Change</th></tr></thead>
        <tbody>
          {rows.map((c) => {
            const good = c.diff ? (c.diff > 0) !== !!c.metric.lowerIsBetter : null;
            const neutral = ['Bodyweight', 'Chest', 'Waist', 'Arm'].some((n) => c.metric.label.startsWith(n));
            return (
              <tr key={c.label} className="border-t border-line">
                <td className="py-2 pr-2">{c.label}</td><td className="px-2 text-muted">{show(c, c.previous)}</td><td className="px-2">{show(c, c.current)}</td>
                <td className={good === null || neutral ? 'text-muted' : good ? 'text-xp' : 'text-amber-400'}>
                  {c.diff === null ? 'No baseline' : `${c.diff > 0 ? '+' : ''}${show(c, c.diff)}${c.pct === null ? '' : ` (${c.pct > 0 ? '+' : ''}${c.pct}%)`}`}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const axis = { stroke: '#8b929c', fontSize: 11, tickLine: false, axisLine: false } as const;
const tip = { contentStyle: { background: '#15171a', border: '1px solid #25282d', borderRadius: 8, fontSize: 12 }, cursor: { fill: '#ffffff0a' } };

export function Chart({ title, data, type = 'bar', name = 'XP', height = 180 }: { title: string; data: { label: string; value: number }[]; type?: 'bar' | 'line'; name?: string; height?: number }) {
  const parts = (
    <>
      <CartesianGrid stroke="#25282d" vertical={false} />
      <XAxis dataKey="label" {...axis} minTickGap={12} />
      <YAxis {...axis} width={44} />
      <Tooltip {...tip} />
    </>
  );
  return (
    <div className="card">
      <h3 className="h2">{title}</h3>
      {!data.length ? <Empty>Nothing to chart yet.</Empty> : (
        <ResponsiveContainer width="100%" height={height}>
          {type === 'bar'
            ? <BarChart data={data}>{parts}<Bar dataKey="value" name={name} fill="#3fcf8e" radius={[4, 4, 0, 0]} maxBarSize={36} /></BarChart>
            : <LineChart data={data}>{parts}<Line dataKey="value" name={name} stroke="#3fcf8e" strokeWidth={2} dot={data.length < 20} /></LineChart>}
        </ResponsiveContainer>
      )}
    </div>
  );
}

/** Inputs for one dimension's measurements. */
export function Measurements({ dim, value, onChange }: { dim: Dim; value: Data; onChange: (d: Data) => void }) {
  const set = (k: string, v: string | boolean) => onChange({ ...value, [k]: v });
  return (
    <div className="grid grid-cols-2 gap-3">
      {FIELDS[dim].map((f) => f.type === 'bool' ? (
        <label key={f.key} className="col-span-2">
          <span className="label">{f.label}?</span>
          <select className="input" value={value[f.key] === undefined ? '' : String(value[f.key])}
            onChange={(e) => { const next = { ...value }; if (e.target.value === '') delete next[f.key]; else next[f.key] = e.target.value === 'true'; onChange(next); }}>
            <option value="">Not recorded</option><option value="true">Yes</option><option value="false">Not today</option>
          </select>
        </label>
      ) : (
        <label key={f.key} className={f.type === 'long' ? 'col-span-2' : ''}>
          <span className="label">{f.label}</span>
          {f.type === 'long' ? <textarea className="input" rows={2} maxLength={500} value={String(value[f.key] ?? '')} onChange={(e) => set(f.key, e.target.value)} />
            : f.type === 'select' ? <select className="input" value={String(value[f.key] ?? '')} onChange={(e) => set(f.key, e.target.value)}><option value="">—</option>{f.options!.map((o) => <option key={o}>{o}</option>)}</select>
            : <input className="input" type={f.type === 'number' ? 'number' : 'text'} inputMode={f.type === 'number' ? 'decimal' : undefined} min={0} max={f.max} step="any" maxLength={500}
                value={String(value[f.key] ?? '')} onChange={(e) => set(f.key, e.target.value)} />}
        </label>
      ))}
    </div>
  );
}
/** Form strings to typed values, dropping blanks. */
export function toData(dim: Dim, d: Data): Data | null {
  const out: Data = {};
  for (const f of FIELDS[dim]) {
    const v = d[f.key];
    if (v === undefined || v === '') continue;
    out[f.key] = f.type === 'number' ? Number(v) : v;
  }
  return Object.keys(out).length ? out : null;
}
