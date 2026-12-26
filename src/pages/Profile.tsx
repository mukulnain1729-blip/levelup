import { Lock, Trophy } from 'lucide-react';
import { ACHIEVEMENTS } from '../domain/config';
import { overallLevel } from '../domain/rules';
import { useStore } from '../ui/store';

export default function Profile() {
  const { data: s } = useStore();
  return (
    <div className="space-y-4">
      <div><h1 className="text-xl font-semibold">{s.profile.username}</h1><p className="text-sm text-muted">{s.profile.bio || 'Add a short bio in Settings.'}</p><p className="mt-1 text-sm">Overall level {overallLevel(s)} · {s.unlocks.length}/{ACHIEVEMENTS.length} achievements</p></div>
      <div className="grid gap-2 sm:grid-cols-2">
        {ACHIEVEMENTS.map((a) => { const u = s.unlocks.find((x) => x.achievement_id === a.id); return (
          <div key={a.id} className={`card flex gap-3 ${u ? '!border-xp/40' : 'opacity-60'}`}>
            {u ? <Trophy className="shrink-0 text-xp" size={20} /> : <Lock className="shrink-0 text-muted" size={20} />}
            <div><div className="text-sm font-medium">{a.name}</div><div className="text-xs text-muted">{u ? `Unlocked ${new Date(u.unlocked_at).toLocaleDateString()}` : a.hint}</div></div>
          </div>
        ); })}
      </div>
    </div>
  );
}
