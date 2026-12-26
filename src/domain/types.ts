export const DIMS = ['strength', 'studies', 'thinking', 'impulse', 'fight', 'money'] as const;
export type Dim = (typeof DIMS)[number];
export type PerDim = Record<Dim, number>;
export type Data = Record<string, string | number | boolean>;

export interface Profile {
  id: string; username: string; bio: string; currency: string;
  thresholds: number[]; daily_caps: PerDim; weekly_targets: PerDim;
  active_days_target: number; money_milestone: number;
  notify_levelup: boolean; notify_review: boolean; created_at: string;
  role?: 'user' | 'admin'; suspended?: boolean;
}
export interface Activity {
  id: string; dimension_id: Dim; key: string | null; name: string;
  xp: number; max_per_day: number; requires_pr: boolean; archived: boolean;
}
export interface Log {
  id: string; activity_id: string; dimension_id: Dim; activity_name: string;
  occurred_on: string; notes: string; xp_awarded: number; request_id: string;
  replaces: string | null; deleted_at: string | null; created_at: string;
}
export interface Tx {
  id: string; dimension_id: Dim; log_id: string | null; amount: number;
  kind: 'award' | 'reversal'; description: string; occurred_on: string; created_at: string;
}
export interface Progress {
  id: string; dimension_id: Dim; log_id: string | null; occurred_on: string;
  data: Data; deleted_at: string | null; created_at: string;
}
export interface WeeklyReview { week_start: string; achievement: string; weakness: string; lesson: string; improve: string }
export interface MonthlyReview { month: string; notes: string }
export interface Target { week_start: string; dimension_id: Dim; xp: number }
export interface Unlock { achievement_id: string; unlocked_at: string }

export interface Snapshot {
  profile: Profile; activities: Activity[]; logs: Log[]; txs: Tx[]; progress: Progress[];
  weekly: WeeklyReview[]; monthly: MonthlyReview[]; targets: Target[]; unlocks: Unlock[];
  balances: PerDim;
}
export interface LogInput {
  activity_id: string; occurred_on: string; notes: string;
  data: Data | null; request_id: string; replaces?: string | null;
}
