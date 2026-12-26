import { DIMS, type Snapshot } from '../domain/types';
import type { Backend } from './backend';
import * as engine from './engine';

const KEY = 'levelup.v1';

export function createLocalBackend(): Backend {
  const read = (): Snapshot => {
    const raw = localStorage.getItem(KEY);
    if (!raw) return engine.emptySnapshot('Player');
    try { return JSON.parse(raw) as Snapshot; }
    catch { throw new Error('Saved local data is unreadable. Clear this site\'s storage to start again.'); }
  };
  const write = (s: Snapshot) => localStorage.setItem(KEY, JSON.stringify(s));
  const change = async (fn: (s: Snapshot) => Snapshot | void) => { const s = read(); write(fn(s) ?? s); };

  return {
    async load() { const s = read(); write(s); return s; },
    async log(input) { const r = engine.logActivity(read(), input); write(r.snapshot); return { awarded: r.awarded }; },
    voidLog: (id) => change((s) => engine.voidLog(s, id)),
    addProgress: (d, date, data) => change((s) => engine.addProgress(s, d, date, data)),
    voidProgress: (id) => change((s) => engine.voidProgress(s, id)),
    saveProfile: (patch) => change((s) => { Object.assign(s.profile, patch); return engine.finish(s); }),
    saveActivity: (a) => change((s) => {
      if (!a.name.trim() || a.xp < 0 || a.xp > 100 || a.max_per_day < 1 || a.max_per_day > 24) throw new Error('Use a name, XP 0–100 and a daily limit of 1–24.');
      const old = s.activities.find((x) => x.id === a.id);
      if (old) Object.assign(old, a, { dimension_id: old.dimension_id });
      else s.activities.push({ ...a, id: crypto.randomUUID(), key: null, requires_pr: false });
    }),
    saveWeekly: (r) => change((s) => { s.weekly = [...s.weekly.filter((x) => x.week_start !== r.week_start), r]; }),
    saveMonthly: (r) => change((s) => { s.monthly = [...s.monthly.filter((x) => x.month !== r.month), r]; }),
    saveTargets: (week_start, t) => change((s) => {
      s.targets = [...s.targets.filter((x) => x.week_start !== week_start), ...DIMS.map((d) => ({ week_start, dimension_id: d, xp: t[d] }))];
    }),
    async deleteAccount() { localStorage.removeItem(KEY); },
  };
}
