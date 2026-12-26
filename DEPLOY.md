# Put LEVELUP online

You need free accounts at supabase.com, github.com and vercel.com. Commands are for Windows.

## 0. Keep your demo data
Before adding any keys: open the local app → Settings → **Download JSON**.

## 1. Database (Supabase)
1. Create a **new** project. Save the database password.
2. SQL Editor: paste and run `supabase/migrations/0001_levelup.sql`, then `0002_accounts_admin.sql`. Each runs once, in that order.
3. Copy the Project URL and the **anon / publishable** key from the project's API settings.
   Never use the service-role / secret key in this app.

## 2. Run it locally against the database
    copy .env.example .env.local
    notepad .env.local
Set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` and `VITE_CONTACT_EMAIL`, then `npm run dev`.

## 3. Sign-in settings (Supabase → Authentication)
- URL Configuration: add `http://localhost:5173` to Redirect URLs.
- Passwords: set minimum length to 8 and require letters and digits, to match the app.
- **Email: set up custom SMTP before inviting anyone.** The built-in sender only delivers to your project
  team's addresses and allows about 2 messages an hour. Any SMTP provider works (e.g. Resend, Brevo);
  most need a domain or sender you have verified.
  For a private test you can turn off "Confirm email" instead; turn it back on before going public.

## 4. Make yourself admin
Register in the app, then run in the SQL Editor:

    update public.profiles set role = 'admin'
    where id = (select id from auth.users where email = 'you@example.com');

Reload. **Admin** appears in the profile menu. Then use Settings → Import a backup for your demo data.

## 5. Publish
Create an empty **private** GitHub repository, then in the project folder:

    git init
    git add .
    git commit -m "LEVELUP"
    git branch -M main
    git remote add origin https://github.com/YOUR-NAME/levelup.git
    git push -u origin main

`.env.local` is ignored by git. In Vercel: Add New Project → import the repository (Vite is detected) →
add the same `VITE_` variables → Deploy.

Then in Supabase URL Configuration set **Site URL** to your Vercel address and add it to Redirect URLs.

## 6. Check the live site
- [ ] Register with a second email; the confirmation arrives
- [ ] That user sees none of your data and no Admin menu
- [ ] Password reset and email change work
- [ ] Suspend, restore and delete the test user from Admin
- [ ] Turn registration off and on
- [ ] On your phone: browser menu → Add to Home screen

## Running it
- Back up the database (check what your Supabase plan includes; free projects can also be paused when idle).
- Enable CAPTCHA protection only after adding a CAPTCHA widget to the sign-in form; it is not built in.
- Database changes: add a new numbered migration; don't edit ones you've already run.
- If you collect other people's data, have the privacy notice (`src/pages/Privacy.tsx`) checked against the law that applies to you.

## Optional: Google sign-in
Enable the Google provider in Supabase (needs a Google OAuth client), then set `VITE_GOOGLE_AUTH=true`.
