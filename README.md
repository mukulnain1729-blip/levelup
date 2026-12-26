# LEVELUP
Measure your growth. Earn your progress.

## Run it (local demo mode, no account needed)
Needs Node 20.19+ or 22.12+.

    npm install
    npm run dev        # open the URL it prints

Data is saved in this browser's localStorage: unencrypted, no sign-in, lost if you clear site data.
Export from Settings to keep a copy. Demo data does **not** move to Supabase automatically.

## Go online
Follow [DEPLOY.md](DEPLOY.md): Supabase, sign-in email, first admin, Vercel.

A production build without Supabase keys shows a configuration error. Set `VITE_ALLOW_DEMO=true` to publish a demo.

## Accounts and admin
Register, sign in, email confirmation, password reset, email and password change, sign out everywhere, export, delete account.
Admins can search, suspend, restore, promote and delete users, close registration and post an announcement.
They get no screen or function for reading other users' entries.

## Commands
`npm test` (XP, levels, analytics, database permissions) · `npm run typecheck` · `npm run build`

## Rules worth knowing
- **XP** is written only by database functions. The ledger is append-only: edits and deletes add a reversal.
- **Daily cap** (default 60 per dimension) and per-activity daily limits apply to the entry's date. Deleting an
  entry doesn't top up later entries that were clipped by the cap.
- **Backdating** is allowed up to 30 days.
- **Personal record**: heavier than every earlier lift of that exercise, or same weight with more reps.
- **Overall level**: average of the six dimension levels, rounded down.
- **Consistency**: active days against your weekly target over the last 1 to 4 weeks.
- **Active week**: at least one activity, Monday to Sunday.
- **Impulse Control** has no abstinence streaks or penalties. The check-in earns XP whatever the answer.
- XP is self-reported. Limits stop accidents and padding, not someone determined to log things they didn't do.
- Reminders are in-app only (no push or email).

## Layout
    src/domain   types, defaults, level/record/achievement rules, comparisons
    src/data     backend interface: local (engine) and Supabase (RPC), export
    src/pages    screens
    src/ui       store and shared components
    supabase/migrations   schema, Row Level Security, XP functions
    tests        rules, database and import tests; standin.mjs is a test-only fake Supabase
If you change an award rule, change it in both `src/data/engine.ts` and the SQL.
