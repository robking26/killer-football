# Supabase setup (accounts + cloud stats)

Football Killer uses Supabase for Google sign-in and per-user stats. Until these
env vars are set the app still works — auth is hidden and stats fall back to the
device (localStorage). Do this once when you're ready to turn on cloud stats.

## 1. Create the project
1. Create a project at https://supabase.com (free tier is fine).
2. Project → **Settings → API**: copy the **Project URL** and the **anon public** key.

## 2. Env vars (Vercel → Settings → Environment Variables)
```
NEXT_PUBLIC_SUPABASE_URL=https://<your-project>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon public key>
```
(Both are safe to expose to the browser — row-level security protects the data.)

## 3. Run the schema
Supabase → **SQL Editor** → paste the contents of `supabase/migrations/0001_init.sql`
→ Run. This creates `profiles` + `user_stats`, row-level security, the new-user
trigger, and the `bump_stats` function.

## 4. Enable Google sign-in
1. Supabase → **Authentication → Providers → Google** → enable.
2. Create a Google OAuth client at https://console.cloud.google.com
   (APIs & Services → Credentials → OAuth client ID → Web application).
   - Authorised redirect URI: `https://<your-project>.supabase.co/auth/v1/callback`
3. Paste the Google **Client ID** + **Client secret** into Supabase, save.
4. Supabase → **Authentication → URL Configuration**: add your site + preview URLs
   (e.g. `https://www.footballkiller.com`, the Vercel preview domain) to **Redirect URLs**.

## 5. Enable Apple sign-in (required for the App Store)
Apple's guideline 4.8 means if the iOS app offers Google sign-in it **must** also
offer **Sign in with Apple**. So we ship both. (Web works fine with just Google;
add Apple before submitting to the App Store.)
1. Needs an **Apple Developer account** ($99/yr).
2. In the Apple Developer portal: create an **App ID**, a **Services ID** (this is
   your Apple "client id"), and a **Sign in with Apple key** (.p8) — note the Key
   ID + Team ID.
3. Services ID → configure: add the domain + return URL
   `https://<your-project>.supabase.co/auth/v1/callback`.
4. Supabase → **Authentication → Providers → Apple** → enable, paste the Services
   ID (client id) + the client secret (a JWT generated from the .p8 key).
5. Same **Redirect URLs** as Google (site + preview domains).

The code already supports both — `useAuth()` exposes `signInWithGoogle()` and
`signInWithApple()`; show **both buttons** wherever sign-in appears.

## That's it
Once the env vars are live, "Continue with Google" / "Continue with Apple" work,
stats sync to the cloud, and a device's anonymous stats merge into the account on
first sign-in. No env = local-only mode, no errors.
