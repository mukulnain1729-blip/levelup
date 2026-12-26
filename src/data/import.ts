import { addDays, today } from '../domain/dates';
import { FIELDS } from '../domain/config';
import type { Data, Dim, Snapshot } from '../domain/types';
import type { Backend } from './backend';

/** Stored values use 1/0 for yes/no in the cloud; the log functions expect booleans. */
function forInput(dim: Dim, data: Data): Data {
  const out = { ...data };
  for (const f of FIELDS[dim]) if (f.type === 'bool' && out[f.key] !== undefined) out[f.key] = Boolean(out[f.key]);
  return out;
}

export function parseBackup(text: string): Snapshot {
  let s: Snapshot;
  try { s = JSON.parse(text); } catch { throw new Error('That file is not valid JSON.'); }
  if (!s || ![s.activities, s.logs, s.progress].every(Array.isArray)) throw new Error('That is not a LEVELUP backup.');
  return s;
}

/**
 * Replays a JSON backup through the normal rules, so an import can't create XP that logging couldn't.
 * Re-importing is safe: entries keep their request id. Entries older than 30 days are skipped.
 */
export async function importBackup(backend: Backend, backup: Snapshot) {
  const current = await backend.load();
  const oldest = addDays(today(), -30);
  let added = 0, skipped = 0;

  for (const a of backup.activities.filter((x) => !x.key && !x.archived))
    if (!current.activities.some((x) => x.dimension_id === a.dimension_id && x.name === a.name))
      await backend.saveActivity({ dimension_id: a.dimension_id, name: a.name, xp: a.xp, max_per_day: a.max_per_day, archived: false });
  const activities = (await backend.load()).activities;

  // measurements without an activity go first, so records have their baselines
  const same = (a: Data, b: Data) => JSON.stringify(Object.entries(forInput('impulse', a)).sort()) === JSON.stringify(Object.entries(forInput('impulse', b)).sort());
  const byDate = <T extends { occurred_on: string; created_at: string }>(xs: T[]) =>
    [...xs].sort((a, b) => a.occurred_on.localeCompare(b.occurred_on) || a.created_at.localeCompare(b.created_at));
  for (const p of byDate(backup.progress.filter((x) => !x.log_id && !x.deleted_at))) {
    if (current.progress.some((x) => !x.deleted_at && x.dimension_id === p.dimension_id && x.occurred_on === p.occurred_on && same(x.data, p.data))) continue;
    if (p.occurred_on < oldest) { skipped++; continue; }
    await backend.addProgress(p.dimension_id, p.occurred_on, forInput(p.dimension_id, p.data));
    added++;
  }

  for (const log of byDate(backup.logs.filter((x) => !x.deleted_at))) {
    if (current.logs.some((x) => x.request_id === log.request_id)) continue;
    const old = backup.activities.find((a) => a.id === log.activity_id);
    const match = activities.find((a) => !a.archived && (old?.key ? a.key === old.key : a.dimension_id === log.dimension_id && a.name === old?.name));
    if (!match || log.occurred_on < oldest) { skipped++; continue; }
    const p = backup.progress.find((x) => x.log_id === log.id);
    try {
      await backend.log({ activity_id: match.id, occurred_on: log.occurred_on, notes: log.notes, data: p ? forInput(log.dimension_id, p.data) : null, request_id: log.request_id });
      added++;
    } catch { skipped++; }
  }
  return { added, skipped };
}
