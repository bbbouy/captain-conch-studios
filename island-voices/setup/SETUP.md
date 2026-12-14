# Island Voices: turning the site on

The site is live in **preview mode** right now. Every page works, the recorder works, but nothing a visitor types, records or uploads is sent or saved. These steps switch it to the real thing. Claude can do most of them for you in Chrome once you are signed in.

**Do step 0 first.** Don't open sign-ups to the public until the legal review is done.

## 0. Legal review (free)
Take `LEGAL-REVIEW.md`, the Contributor Agreement, Privacy Notice, Website Terms and Data Licence pages to the Eugene Dupuch Law School Legal Aid Clinic (City Corporate Centre, Rosetta St., Palmdale, Mon–Fri 9:30–4:30).

## 1. Free database and private file storage (Supabase)
1. Go to supabase.com and sign in with GitHub or Google. Create a new project named `island-voices` (free plan). Pick a US East region. Save the database password somewhere safe.
2. In the project: **SQL Editor → New query**, paste all of `supabase.sql`, press **Run**. Then run `update-fixed-rate.sql` the same way.
3. **Authentication → URL Configuration**: Site URL `https://bbbouy.github.io/captain-conch-studios/island-voices/join.html`; add Redirect URLs `https://bbbouy.github.io/captain-conch-studios/island-voices/*`.
4. **Project Settings → API**: copy the **Project URL** and the **anon public** key into `assets/config.js` (`SUPABASE_URL`, `SUPABASE_ANON_KEY`). Never put the `service_role` key in the website.
5. The free plan's sign-in emails are limited to a few per hour. Before launch, set up custom email sending (Authentication → Emails → SMTP), for example with a free Resend or Brevo account.

## 2. Admin
Your admin email is `sssupagogeta@gmail.com` (set in `supabase.sql`). Open `admin.html`, sign in with that email, and you'll see age checks, clips, speakers, batches and company requests. To add another admin: SQL Editor → `insert into admins (email) values ('their@email.com');`

## 3. Test it yourself
Sign up on `join.html` as a speaker with your own details, upload your ID, approve yourself in `admin.html`, record a session, then accept your clips.

## 4. AI age check (Didit, 500 free ID checks a month)
1. Sign up at didit.me (business console). Create a **workflow** with **ID Verification** + **Liveness** + **Face Match** (add Age Estimation if you like). Copy the **workflow ID** and an **API key**.
2. Supabase → **Edge Functions**: create function `didit` from `functions/didit/index.ts`, and function `didit-webhook` from `functions/didit-webhook/index.ts` with **Verify JWT turned OFF**. Both use `functions/_shared/didit.ts`. (Or with the Supabase CLI: copy the `functions` folder into `supabase/functions` and run `supabase functions deploy didit` and `supabase functions deploy didit-webhook --no-verify-jwt`.)
3. Edge Functions → **Secrets**: `DIDIT_API_KEY`, `DIDIT_WORKFLOW_ID`. (Both functions are already deployed, with legacy JWT verification turned off.)
4. In Didit, set the webhook URL to `https://YOUR-PROJECT.supabase.co/functions/v1/didit-webhook`.
5. In `assets/config.js` set `DIDIT_ENABLED: true`.

How it works: the speaker does the ID + selfie check on Didit. Didit's AI result comes back (pass, flagged, age on the ID). It lands in **Age checks** in your admin, where you make the final call. ID images stay with Didit; we only keep a short summary. The manual "upload your ID" option stays as a backup; those photos are deleted the moment you approve or reject.

## 5. Payments
When a buyer pays: **Batches and pay → Buyer paid: enter amount**. Enter what you received (private) and the speaker rate ($6–8 per accepted hour). Each speaker's pay is worked out from their accepted minutes; recordings already paid in an earlier sale aren't paid again. Pay them, then press **Mark paid**. Speakers see the full breakdown in their account.

## What's where
| File | What it is |
|---|---|
| `index.html` | Home page for speakers |
| `companies.html` | The data package for buyers + request form |
| `join.html` | Sign-up, agreement, age check, speaker account |
| `record.html` | The recorder (phone or computer) |
| `admin.html` | Your admin (not linked anywhere public) |
| `legal/` | Contributor Agreement, Privacy Notice, Website Terms, Data Licence |
| `assets/prompts.js` | The sentences and questions speakers record (add more any time) |
| `setup/` | Database, Didit functions, these notes |
