import { useEffect, useState } from 'react';
import { getSettings } from '../data/admin';
import { supabase } from '../data/supabase';

type Mode = 'in' | 'up' | 'reset';
const TITLES: Record<Mode, string> = { in: 'Sign in', up: 'Create account', reset: 'Send reset link' };
const google = import.meta.env.VITE_GOOGLE_AUTH === 'true';

function friendly(message: string) {
  if (/invalid login/i.test(message)) return 'Email or password is incorrect.';
  if (/not confirmed/i.test(message)) return 'Confirm your email first. You can resend the link below.';
  if (/rate limit/i.test(message)) return 'Too many attempts. Wait a while and try again.';
  if (/database error saving/i.test(message)) return 'Could not create the account. Registration may be closed.';
  return message;
}

export default function Auth({ recovering, done }: { recovering: boolean; done: () => void }) {
  const [mode, setMode] = useState<Mode>('in');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [open, setOpen] = useState(true);
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { getSettings().then((s) => setOpen(s.registration_open)).catch(() => {}); }, []);
  const creating = recovering || mode === 'up';
  const go = (m: Mode) => { setMode(m); setMsg(null); setUnconfirmed(false); setPassword(''); setConfirm(''); };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (creating && password !== confirm) return setMsg({ text: 'The passwords do not match.' });
    if (creating && !(/[a-zA-Z]/.test(password) && /\d/.test(password))) return setMsg({ text: 'Use at least 8 characters with a letter and a number.' });
    setBusy(true); setMsg(null); setUnconfirmed(false);
    const auth = supabase!.auth, redirect = window.location.origin;
    try {
      if (recovering) {
        const { error } = await auth.updateUser({ password });
        if (error) throw error;
        done();
      } else if (mode === 'in') {
        const { error } = await auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (mode === 'up') {
        const { data, error } = await auth.signUp({ email, password, options: { emailRedirectTo: redirect, data: { username: name.trim() } } });
        if (error) throw error;
        if (!data.session) { go('in'); setUnconfirmed(true); setMsg({ text: 'Check your email to confirm your account, then sign in.', ok: true }); }
      } else {
        const { error } = await auth.resetPasswordForEmail(email, { redirectTo: redirect });
        if (error) throw error;
        setMsg({ text: 'If that address has an account, a reset link is on its way.', ok: true });
      }
    } catch (err) {
      const m = (err as Error).message;
      setUnconfirmed(/not confirmed/i.test(m));
      setMsg({ text: friendly(m) });
    } finally { setBusy(false); }
  }

  async function resend() {
    const { error } = await supabase!.auth.resend({ type: 'signup', email, options: { emailRedirectTo: window.location.origin } });
    setMsg(error ? { text: friendly(error.message) } : { text: 'Confirmation email sent.', ok: true });
  }

  const passwordInput = (label: string, value: string, set: (v: string) => void) => (
    <label className="block"><span className="label">{label}</span>
      <input className="input" type={show ? 'text' : 'password'} autoComplete={creating ? 'new-password' : 'current-password'} minLength={8} maxLength={72} required value={value} onChange={(e) => set(e.target.value)} /></label>
  );

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center p-4">
      <h1 className="text-2xl font-semibold tracking-tight">LEVEL<span className="text-xp">UP</span></h1>
      <p className="mb-6 text-sm text-muted">Measure your growth. Earn your progress.</p>
      {mode === 'up' && !open ? <p className="card text-sm">Registration is currently closed.</p> : (
        <form onSubmit={submit} className="card space-y-3">
          {!recovering && mode === 'up' && <label className="block"><span className="label">Username</span><input className="input" required maxLength={40} autoComplete="nickname" value={name} onChange={(e) => setName(e.target.value)} /></label>}
          {!recovering && <label className="block"><span className="label">Email</span><input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>}
          {(recovering || mode !== 'reset') && passwordInput(recovering ? 'New password' : 'Password', password, setPassword)}
          {creating && passwordInput('Confirm password', confirm, setConfirm)}
          {(recovering || mode !== 'reset') && <label className="flex items-center gap-2 text-xs text-muted"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />Show password</label>}
          {!recovering && mode === 'up' && <label className="flex items-start gap-2 text-xs text-muted"><input type="checkbox" required checked={agreed} onChange={(e) => setAgreed(e.target.checked)} /><span>I have read the <a className="underline" href="/privacy" target="_blank">privacy notice</a>.</span></label>}
          <button className="btn-primary w-full" disabled={busy}>{busy ? 'Please wait…' : recovering ? 'Set new password' : TITLES[mode]}</button>
          {msg && <p role="alert" className={`text-sm ${msg.ok ? 'text-xp' : 'text-amber-300'}`}>{msg.text}</p>}
          {unconfirmed && email && <button type="button" className="btn w-full" onClick={resend}>Resend confirmation email</button>}
          {google && !recovering && mode !== 'reset' && <button type="button" className="btn w-full" onClick={() => supabase!.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } })}>Continue with Google</button>}
        </form>
      )}
      {!recovering && (
        <div className="mt-3 flex justify-between text-sm text-muted">
          <button className="cursor-pointer underline" onClick={() => go(mode === 'in' ? 'up' : 'in')}>{mode === 'in' ? 'Create account' : 'Back to sign in'}</button>
          {mode === 'in' && <button className="cursor-pointer underline" onClick={() => go('reset')}>Forgot password?</button>}
        </div>
      )}
      <a className="mt-6 text-center text-xs text-muted underline" href="/privacy">Privacy</a>
    </main>
  );
}
