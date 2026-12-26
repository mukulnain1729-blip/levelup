import { supabase } from './supabase';

export interface AppSettings { registration_open: boolean; announcement: string }
export interface AdminUser { id: string; email: string; username: string; role: 'user' | 'admin'; suspended: boolean; joined: string; last_sign_in: string | null; entries: number; total: number }
export interface Stats { users: number; new_7d: number; active_7d: number; suspended: number; entries: number }

export async function getSettings(): Promise<AppSettings> {
  const { data, error } = await supabase!.from('app_settings').select('registration_open, announcement').single();
  if (error) throw new Error(error.message);
  return data as AppSettings;
}
async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase!.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}
export const adminStats = () => rpc<Stats>('admin_stats');
export const adminUsers = (search: string, offset: number) => rpc<AdminUser[]>('admin_users', { p_search: search, p_offset: offset });
export const adminUpdate = (user: string, action: string) => rpc('admin_update_user', { p_user: user, p_action: action });
export const saveSettings = (s: AppSettings) => rpc('admin_save_settings', { p_open: s.registration_open, p_announcement: s.announcement });
