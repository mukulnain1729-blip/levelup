import type { Activity, Dim, PerDim, Profile } from './types';

export const DEFAULT_THRESHOLDS = [0, 100, 250, 450, 700, 1000, 1400, 1900, 2500, 3200];
export const per = (n: number): PerDim => ({ strength: n, studies: n, thinking: n, impulse: n, fight: n, money: n });

export const DIM_INFO: Record<Dim, { name: string; description: string }> = {
  strength: { name: 'Strength', description: 'Physical development and strength.' },
  studies: { name: 'Studies', description: 'Academic and technical development.' },
  thinking: { name: 'Critical Thinking', description: 'Logical reasoning and independent thinking.' },
  impulse: { name: 'Impulse Control', description: 'Self-control and intentional behaviour.' },
  fight: { name: 'Fight', description: 'Boxing, combat training and fighting ability.' },
  money: { name: 'Money', description: 'Financial growth and income generation.' },
};

/** [dimension, key, name, xp, max per day, requires personal record] — mirrored in the SQL migration. */
export const DEFAULT_ACTIVITIES: [Dim, string, string, number, number, boolean][] = [
  ['strength', 'gym_session', 'Complete gym session', 20, 1, false],
  ['strength', 'beat_record', 'Beat previous performance record', 10, 3, true],
  ['studies', 'study_hour', 'One focused study hour', 10, 6, false],
  ['studies', 'hard_problems', 'Solve three challenging problems', 10, 4, false],
  ['studies', 'mastery_test', 'Topic mastery assessment', 20, 2, false],
  ['thinking', 'reasoning', 'Reasoning exercise', 15, 3, false],
  ['thinking', 'written_analysis', 'Written analytical exercise', 20, 2, false],
  ['impulse', 'checkin', 'Daily intentionality check-in', 10, 1, false],
  ['impulse', 'boundary', 'Followed a self-defined boundary', 10, 1, false],
  ['fight', 'combat_training', 'Complete combat training', 20, 2, false],
  ['fight', 'technique', 'Improved a technique', 10, 2, false],
  ['money', 'earning_hour', 'One hour of productive earning work', 10, 8, false],
  ['money', 'paid_milestone', 'Paid project milestone', 25, 3, false],
];

export const defaultProfile = (id: string, username: string): Profile => ({
  id, username, bio: '', currency: 'INR', thresholds: DEFAULT_THRESHOLDS,
  daily_caps: per(60), weekly_targets: per(60), active_days_target: 5, money_milestone: 10000,
  notify_levelup: true, notify_review: true, created_at: new Date().toISOString(),
});

export const defaultActivities = (newId: () => string): Activity[] =>
  DEFAULT_ACTIVITIES.map(([dimension_id, key, name, xp, max_per_day, requires_pr]) =>
    ({ id: newId(), dimension_id, key, name, xp, max_per_day, requires_pr, archived: false }));

export interface Field {
  key: string; label: string; type: 'number' | 'text' | 'bool' | 'long' | 'select';
  max?: number; options?: string[];
}
const score = (key: string, label: string): Field => ({ key, label, type: 'number', max: 10 });
const num = (key: string, label: string): Field => ({ key, label, type: 'number' });
const text = (key: string, label: string): Field => ({ key, label, type: 'text' });

export const FIELDS: Record<Dim, Field[]> = {
  strength: [text('exercise', 'Exercise'), num('weight', 'Weight lifted (kg)'), num('reps', 'Repetitions'), num('bodyweight', 'Bodyweight (kg)'),
    num('chest', 'Chest (cm)'), num('waist', 'Waist (cm)'), num('arm', 'Arm (cm)')],
  studies: [text('subject', 'Subject'), text('topic', 'Topic'), num('problems', 'Problems solved'), num('concepts', 'Concepts mastered'),
    { key: 'score', label: 'Assessment score (%)', type: 'number', max: 100 }, { key: 'hours', label: 'Study hours', type: 'number', max: 16 }],
  thinking: [text('exercise', 'Reasoning exercise'), text('category', 'Category'),
    { key: 'difficulty', label: 'Difficulty', type: 'select', options: ['Easy', 'Medium', 'Hard'] },
    { key: 'score', label: 'Assessment score (%)', type: 'number', max: 100 },
    score('fallacy', 'Spotting fallacies and weak assumptions (0–10)'), { key: 'observations', label: 'Observations', type: 'long' }],
  impulse: [{ key: 'followed', label: 'I followed my personal boundaries', type: 'bool' }, text('trigger', 'Trigger (optional, private)')],
  fight: [text('discipline', 'Discipline'), { key: 'minutes', label: 'Duration (min)', type: 'number', max: 600 }, text('techniques', 'Techniques practiced'),
    score('footwork', 'Footwork (0–10)'), score('defence', 'Defence (0–10)'), score('conditioning', 'Conditioning (0–10)'),
    score('sparring', 'Sparring performance (0–10)'), score('composure', 'Composure (0–10)'), { key: 'feedback', label: 'Coach feedback', type: 'long' }],
  money: [num('income', 'Income earned'), num('savings', 'Total savings now'), num('expenses', 'Expenses'), num('milestones', 'Paid milestones'),
    { key: 'hours', label: 'Productive hours', type: 'number', max: 16 }, text('skill', 'Skill developed')],
};

export interface Metric { key: string; label: string; agg: 'max' | 'sum' | 'avg' | 'last'; group?: string; lowerIsBetter?: boolean; money?: boolean }
export const METRICS: Record<Dim, Metric[]> = {
  strength: [{ key: 'weight', label: 'Best lift (kg)', agg: 'max', group: 'exercise' }, { key: 'bodyweight', label: 'Bodyweight (kg)', agg: 'last' },
    { key: 'chest', label: 'Chest (cm)', agg: 'last' }, { key: 'waist', label: 'Waist (cm)', agg: 'last' }, { key: 'arm', label: 'Arm (cm)', agg: 'last' }],
  studies: [{ key: 'score', label: 'Avg assessment score', agg: 'avg' }, { key: 'problems', label: 'Problems solved', agg: 'sum' },
    { key: 'concepts', label: 'Concepts mastered', agg: 'sum' }, { key: 'hours', label: 'Study hours', agg: 'sum' }],
  thinking: [{ key: 'score', label: 'Avg assessment score', agg: 'avg' }, { key: 'fallacy', label: 'Fallacy spotting', agg: 'avg' }],
  impulse: [{ key: 'followed', label: 'Boundaries followed (%)', agg: 'avg' }],
  fight: [{ key: 'footwork', label: 'Footwork', agg: 'avg' }, { key: 'defence', label: 'Defence', agg: 'avg' }, { key: 'conditioning', label: 'Conditioning', agg: 'avg' },
    { key: 'sparring', label: 'Sparring', agg: 'avg' }, { key: 'composure', label: 'Composure', agg: 'avg' }, { key: 'minutes', label: 'Training minutes', agg: 'sum' }],
  money: [{ key: 'income', label: 'Income', agg: 'sum', money: true }, { key: 'savings', label: 'Savings', agg: 'last', money: true },
    { key: 'expenses', label: 'Expenses', agg: 'sum', money: true, lowerIsBetter: true }, { key: 'hours', label: 'Productive hours', agg: 'sum' },
    { key: 'milestones', label: 'Paid milestones', agg: 'sum' }],
};

export const ACHIEVEMENTS = [
  { id: 'xp_100', name: 'First 100 XP', hint: 'Earn 100 XP in total.' },
  { id: 'level_up', name: 'First level-up', hint: 'Reach level 2 in any dimension.' },
  { id: 'weeks_7', name: 'Seven active weeks', hint: 'Log in seven consecutive weeks.' },
  { id: 'study_100', name: '100 study hours', hint: 'Record 100 study hours.' },
  { id: 'first_pr', name: 'First strength record', hint: 'Beat an earlier lift.' },
  { id: 'combat_20', name: '20 combat sessions', hint: 'Complete 20 combat trainings.' },
  { id: 'paid_project', name: 'First paid project', hint: 'Log a paid project milestone.' },
  { id: 'money_goal', name: 'First financial milestone', hint: 'Reach your income milestone (Settings).' },
];
