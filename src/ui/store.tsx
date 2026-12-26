import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Backend } from '../data/backend';
import { DIM_INFO } from '../domain/config';
import { today } from '../domain/dates';
import { levelInfo } from '../domain/rules';
import { DIMS, type LogInput, type Snapshot } from '../domain/types';

interface Store {
  data: Snapshot; backend: Backend; mode: 'local' | 'cloud';
  /** Runs a change, reloads and reports errors. Returns true on success. */
  act(fn: () => Promise<unknown>, message?: string): Promise<boolean>;
  logActivity(input: Omit<LogInput, 'request_id'> & { request_id?: string }): Promise<boolean>;
}
const Ctx = createContext<Store | null>(null);
export const useStore = () => useContext(Ctx)!;

export function StoreProvider({ backend, mode, children }: { backend: Backend; mode: 'local' | 'cloud'; children: ReactNode }) {
  const [data, setData] = useState<Snapshot | null>(null);
  const [loadError, setLoadError] = useState('');
  const [toast, setToast] = useState<{ text: string; error?: boolean; key: number } | null>(null);
  const say = (text: string, error = false) => setToast({ text, error, key: Date.now() });

  const load = useCallback(async () => {
    const s = await backend.load();
    setData(s);
    return s;
  }, [backend]);
  useEffect(() => { load().catch((e) => setLoadError(e.message)); }, [load]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  if (loadError) return <div className="p-8 text-center text-sm">Could not load your data: {loadError} <button className="btn ml-2" onClick={() => location.reload()}>Retry</button></div>;
  if (!data) return <div className="p-8 text-center text-sm text-muted">Loading…</div>;

  const act: Store['act'] = async (fn, message) => {
    try { await fn(); await load(); if (message) say(message); return true; }
    catch (e) { say((e as Error).message, true); return false; }
  };

  const logActivity: Store['logActivity'] = async (input) => {
    try {
      const { awarded } = await backend.log({ ...input, request_id: input.request_id ?? crypto.randomUUID() });
      const next = await load();
      let text = awarded > 0 ? `+${awarded} XP earned` : 'Saved. Daily XP cap reached, so no extra XP.';
      if (next.profile.notify_levelup) {
        for (const d of DIMS) {
          const l = levelInfo(next.balances[d], next.profile.thresholds).level;
          if (l > levelInfo(data.balances[d], data.profile.thresholds).level) text += ` · Level up! ${DIM_INFO[d].name} is now level ${l}`;
        }
        if (next.unlocks.length > data.unlocks.length) text += ' · Achievement unlocked';
      }
      say(text);
      return true;
    } catch (e) { say((e as Error).message, true); return false; }
  };

  return (
    <Ctx.Provider value={{ data, backend, mode, act, logActivity }}>
      {children}
      {toast && (
        <div key={toast.key} role="status" className={`pop fixed inset-x-4 bottom-20 z-50 mx-auto max-w-md rounded-xl border bg-card p-3 text-center text-sm shadow-2xl md:bottom-6 ${toast.error ? 'border-red-500/60 text-red-300' : 'border-xp/60 text-xp'}`}>{toast.text}</div>
      )}
    </Ctx.Provider>
  );
}
export const quickInput = (activity_id: string) => ({ activity_id, occurred_on: today(), notes: '', data: null });
