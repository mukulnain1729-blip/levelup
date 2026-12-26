import { describe, expect, it } from 'vitest';
import { emptySnapshot, logActivity } from '../src/data/engine';
import { createLocalBackend } from '../src/data/local';
import { importBackup, parseBackup } from '../src/data/import';
import { today } from '../src/domain/dates';

const mem = new Map<string, string>();
globalThis.localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) } as Storage;

describe('backup import', () => {
  it('replays entries once and ignores forged XP', async () => {
    const s = emptySnapshot('old');
    const made = logActivity(s, { activity_id: s.activities[0].id, occurred_on: today(), notes: '', data: { exercise: 'Squat', weight: 80, reps: 5 }, request_id: 'r1' }).snapshot;
    made.logs[0].xp_awarded = 99999;
    const backend = createLocalBackend();
    expect(await importBackup(backend, parseBackup(JSON.stringify(made)))).toEqual({ added: 1, skipped: 0 });
    expect(await importBackup(backend, made)).toEqual({ added: 0, skipped: 0 });
    expect((await backend.load()).balances.strength).toBe(20);
  });
  it('rejects other files', () => {
    expect(() => parseBackup('{}')).toThrow(/backup/);
    expect(() => parseBackup('nope')).toThrow(/JSON/);
  });
});
