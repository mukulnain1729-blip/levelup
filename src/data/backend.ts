import type { Activity, Data, Dim, LogInput, MonthlyReview, PerDim, Profile, Snapshot, WeeklyReview } from '../domain/types';

export interface Backend {
  load(): Promise<Snapshot>;
  log(input: LogInput): Promise<{ awarded: number }>;
  voidLog(id: string): Promise<void>;
  addProgress(dim: Dim, date: string, data: Data): Promise<void>;
  voidProgress(id: string): Promise<void>;
  saveProfile(patch: Partial<Profile>): Promise<void>;
  saveActivity(a: Omit<Activity, 'id' | 'key' | 'requires_pr'> & { id?: string }): Promise<void>;
  saveWeekly(r: WeeklyReview): Promise<void>;
  saveMonthly(r: MonthlyReview): Promise<void>;
  saveTargets(weekStart: string, targets: PerDim): Promise<void>;
  deleteAccount(): Promise<void>;
}
