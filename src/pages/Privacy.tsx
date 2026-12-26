const contact = import.meta.env.VITE_CONTACT_EMAIL as string | undefined;

export default function Privacy() {
  const items: [string, string][] = [
    ['What is stored', 'Your email, username, activity entries, notes, measurements (including any financial and impulse-control records), reviews and targets.'],
    ['Where', 'In a Supabase database run for this app. Passwords are handled by Supabase Auth and are not readable by the app.'],
    ['Who can see it', 'Other users cannot see your data. App admins can see your email, username, role, sign-up and sign-in dates and number of entries, but the app gives them no screen or function to read your entries. Whoever controls the database itself can technically access everything in it.'],
    ['Your choices', 'Export everything or delete your account at any time in Settings. Deletion removes your data from the live database; provider backups may keep a copy for a limited time.'],
    ['Tracking', 'No advertising or third-party analytics. Your browser stores what is needed to keep you signed in.'],
  ];
  return (
    <main className="mx-auto max-w-lg space-y-4 p-4">
      <a href="/" className="text-sm text-muted underline">← Back to LEVELUP</a>
      <h1 className="text-xl font-semibold">Privacy notice</h1>
      {items.map(([h, t]) => <section key={h} className="card"><h2 className="h2">{h}</h2><p className="text-sm text-muted">{t}</p></section>)}
      {contact && <p className="text-sm">Contact: <a className="underline" href={`mailto:${contact}`}>{contact}</a></p>}
    </main>
  );
}
