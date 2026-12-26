import { BarChart3, ClipboardList, LayoutDashboard, PlusCircle, User } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { BrowserRouter, Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { createLocalBackend } from './data/local';
import { createSupabaseBackend, supabase } from './data/supabase';
import { getSettings } from './data/admin';
import Privacy from './pages/Privacy';
import Auth from './pages/Auth';
import Dashboard from './pages/Dashboard';
import LogPage from './pages/Log';
import { StoreProvider, useStore } from './ui/store';

const Progress = lazy(() => import('./pages/Progress'));
const Dimension = lazy(() => import('./pages/Dimension'));
const Reviews = lazy(() => import('./pages/Reviews'));
const Settings = lazy(() => import('./pages/Settings'));
const Profile = lazy(() => import('./pages/Profile'));
const Admin = lazy(() => import('./pages/Admin'));
/** A production build without Supabase keys is a mistake unless demo mode was asked for. */
const misconfigured = !supabase && import.meta.env.PROD && import.meta.env.VITE_ALLOW_DEMO !== 'true';

const NAV = [['/', 'Dashboard', LayoutDashboard], ['/log', 'Log Activity', PlusCircle], ['/progress', 'Progress', BarChart3], ['/reviews', 'Reviews', ClipboardList]] as const;

function Shell() {
  const { mode, data } = useStore();
  const [menu, setMenu] = useState(false);
  const { pathname } = useLocation();
  const [announcement, setAnnouncement] = useState('');
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => { if (mode === 'cloud') getSettings().then((s) => setAnnouncement(s.announcement)).catch(() => {}); }, [mode, pathname]);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    addEventListener('online', update); addEventListener('offline', update);
    return () => { removeEventListener('online', update); removeEventListener('offline', update); };
  }, []);
  useEffect(() => { setMenu(false); window.scrollTo(0, 0); }, [pathname]);
  return (
    <>
      <header className="sticky top-0 z-20 border-b border-line bg-bg/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-4 px-4">
          <Link to="/" className="font-semibold tracking-tight">LEVEL<span className="text-xp">UP</span></Link>
          {mode === 'local' && <span className="rounded border border-line px-1.5 text-[10px] text-muted">local demo</span>}
          <nav className="ml-4 hidden gap-1 md:flex">{NAV.map(([to, label]) => <NavLink key={to} to={to} end className={({ isActive }) => `rounded-md px-3 py-1.5 text-sm ${isActive ? 'bg-card text-xp' : 'text-muted hover:text-ink'}`}>{label}</NavLink>)}</nav>
          <div className="relative ml-auto">
            <button className="btn !p-2" aria-label="Profile menu" aria-expanded={menu} onClick={() => setMenu(!menu)}><User size={16} /></button>
            {menu && (
              <div className="pop absolute right-0 mt-2 w-48 rounded-xl border border-line bg-card p-1 text-sm shadow-2xl">
                <div className="truncate px-3 py-2 text-muted">{data.profile.username}</div>
                <Link className="block rounded-lg px-3 py-2 hover:bg-bg" to="/profile">Profile &amp; achievements</Link>
                <Link className="block rounded-lg px-3 py-2 hover:bg-bg" to="/settings">Settings</Link>
                {mode === 'cloud' && data.profile.role === 'admin' && <Link className="block rounded-lg px-3 py-2 hover:bg-bg" to="/admin">Admin</Link>}
                {mode === 'cloud' && <button className="block w-full cursor-pointer rounded-lg px-3 py-2 text-left hover:bg-bg" onClick={() => supabase!.auth.signOut()}>Sign out</button>}
              </div>
            )}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 pb-28 pt-4 md:pb-10">
        {!online && <p role="status" className="card mb-3 !border-amber-400/40 text-sm">You're offline. Changes can't be saved to your account until you reconnect.</p>}
        {data.profile.suspended && <p role="alert" className="card mb-3 !border-amber-400/40 text-sm">Your account is suspended. You can view and export your data, or delete your account, but not add or change entries.</p>}
        {announcement && <p className="card mb-3 !border-xp/40 text-sm">{announcement}</p>}
        <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/log" element={<LogPage />} />
            <Route path="/progress" element={<Progress />} />
            <Route path="/reviews" element={<Reviews />} />
            <Route path="/dimension/:dim" element={<Dimension />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </main>
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] md:hidden">
        {NAV.map(([to, label, Icon]) => <NavLink key={to} to={to} end className={({ isActive }) => `flex flex-col items-center gap-1 py-2 text-[11px] ${isActive ? 'text-xp' : 'text-muted'}`}><Icon size={20} />{label}</NavLink>)}
      </nav>
    </>
  );
}

export default function App() {
  const [userId, setUserId] = useState<string | null | undefined>(supabase ? undefined : null);
  const [recovering, setRecovering] = useState(false);
  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
      setUserId(session?.user.id ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  const backend = useMemo(() => (supabase ? (userId ? createSupabaseBackend(userId) : null) : createLocalBackend()), [userId]);

  if (location.pathname === '/privacy') return <Privacy />;
  if (misconfigured) return <div className="p-8 text-center text-sm">This deployment is missing its Supabase settings. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, then rebuild.</div>;
  if (userId === undefined) return <div className="p-8 text-center text-sm text-muted">Loading…</div>;
  if (!backend || recovering) return <Auth recovering={recovering} done={() => setRecovering(false)} />;
  return (
    <BrowserRouter>
      <StoreProvider key={userId ?? 'local'} backend={backend} mode={supabase ? 'cloud' : 'local'}><Shell /></StoreProvider>
    </BrowserRouter>
  );
}
