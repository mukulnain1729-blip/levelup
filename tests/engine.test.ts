import { describe, expect, it } from 'vitest';
import { addProgress, emptySnapshot, logActivity, voidLog } from '../src/data/engine';
import { toCsv } from '../src/data/export';
import { addDays, today, weekStart } from '../src/domain/dates';
import { compareWindow } from '../src/domain/metrics';
import { levelInfo, longestWeekStreak, thresholdFor } from '../src/domain/rules';
import { DEFAULT_THRESHOLDS as T } from '../src/domain/config';
import type { Data, Snapshot } from '../src/domain/types';

const act = (s: Snapshot, key: string) => s.activities.find((a) => a.key === key)!.id;
const log = (s: Snapshot, key: string, data: Data | null = null, date = today(), rid: string = crypto.randomUUID(), replaces?: string) =>
  logActivity(s, { activity_id: act(s, key), occurred_on: date, notes: '', data, request_id: rid, replaces });

describe('levels', () => {
  it('matches every threshold boundary', () => {
    T.forEach((xp, i) => {
      expect(levelInfo(xp, T).level).toBe(i + 1);
      if (xp) expect(levelInfo(xp - 1, T).level).toBe(i);
    });
    expect(levelInfo(175, T)).toMatchObject({ level: 2, into: 75, need: 150, remaining: 75, pct: 50 });
  });
  it('continues past level 10', () => {
    expect(thresholdFor(11, T)).toBe(4000);
    expect(thresholdFor(12, T)).toBe(4900);
    expect(levelInfo(4000, T).level).toBe(11);
  });
});

describe('awards', () => {
  it('awards once per request and respects per-day limits', () => {
    const a = log(emptySnapshot('t'), 'gym_session', null, today(), 'r1');
    expect(a.awarded).toBe(20);
    expect(log(a.snapshot, 'gym_session', null, today(), 'r1').snapshot.txs).toHaveLength(1);
    expect(() => log(a.snapshot, 'gym_session')).toThrow(/limited/);
  });
  it('clips to the daily cap', () => {
    let s = emptySnapshot('t');
    s.profile.daily_caps.studies = 25;
    const got: number[] = [];
    for (let i = 0; i < 4; i++) { const r = log(s, 'study_hour'); got.push(r.awarded); s = r.snapshot; }
    expect(got).toEqual([10, 10, 5, 0]);
    expect(s.balances.studies).toBe(25);
  });
  it('reverses on delete and edit, keeping history', () => {
    let s = log(emptySnapshot('t'), 'gym_session').snapshot;
    s = voidLog(s, s.logs[0].id);
    expect(s.balances.strength).toBe(0);
    expect(s.txs.map((t) => t.amount)).toEqual([20, -20]);
    s = log(s, 'gym_session').snapshot;
    const old = s.logs.at(-1)!;
    s = log(s, 'gym_session', null, addDays(today(), -1), crypto.randomUUID(), old.id).snapshot;
    expect(s.balances.strength).toBe(20);
    expect(s.txs.map((t) => t.amount)).toEqual([20, -20, 20, -20, 20]);
    expect(() => voidLog(s, old.id)).toThrow();
  });
  it('only rewards a real personal record', () => {
    let s = emptySnapshot('t');
    const lift = (weight: number) => ({ exercise: 'Squat', weight, reps: 5 });
    expect(() => log(s, 'beat_record', lift(100))).toThrow(/beat/);
    s = log(s, 'gym_session', lift(80)).snapshot;
    expect(() => log(s, 'beat_record', lift(80))).toThrow(/beat/);
    s = log(s, 'beat_record', lift(85)).snapshot;
    expect(s.unlocks.map((u) => u.achievement_id)).toContain('first_pr');
  });
  it('rejects bad dates and values', () => {
    const s = emptySnapshot('t');
    expect(() => log(s, 'gym_session', null, addDays(today(), 1))).toThrow();
    expect(() => log(s, 'gym_session', { weight: -5 })).toThrow();
  });
});

describe('analytics', () => {
  it('never invents a percentage without a baseline', () => {
    let s = addProgress(emptySnapshot('t'), 'money', today(), { income: 500 });
    expect(compareWindow(s, 'money', today(), 7)[0]).toMatchObject({ current: 500, previous: null, pct: null });
    s = addProgress(s, 'money', addDays(today(), -8), { income: 0 });
    expect(compareWindow(s, 'money', today(), 7)[0]).toMatchObject({ diff: 500, pct: null });
  });
  it('counts consecutive weeks', () => {
    const w = weekStart(today());
    const logs = [0, 7, 14, 35].map((n) => ({ occurred_on: addDays(w, -n) })) as Snapshot['logs'];
    expect(longestWeekStreak(logs)).toBe(3);
  });
  it('neutralises spreadsheet formulas in CSV', () => {
    const s = emptySnapshot('=HYPERLINK("x")');
    expect(toCsv(s)).toContain(`"'=HYPERLINK(""x"")"`);
  });
});
