# Running the site

The day-to-day guide for the person who runs the hosted copy (`ssadvisor` on Fly.io). First-time setup, backups and restoring are in [deploy.md](deploy.md). Run every command below in PowerShell from the project folder.

## 1. Ship an update

Every change goes the same way: commit it on a branch, merge it into `master`, then run the deploy script from the project folder:

```powershell
git checkout master
git merge <your-branch>
.\scripts\deploy.ps1
```

The script does the steps in order and stops at the first problem, so none can be skipped:

1. refuses unless you are on `master` with no uncommitted changes to tracked files
2. checks the migration journal (in order, timestamps rising)
3. runs typecheck, lint and the tests
4. checks you are signed in to Fly
5. backs up the live database, confirms the new file is there and not empty, and keeps a copy named `pre-deploy-<time>.db` that nothing overwrites (the newest 5 are kept)
6. runs `fly deploy --ha=false`
7. waits up to 2 minutes for `/healthz` to say `ok`
8. prints the recent releases and the rollback line

To see what it would do without touching Fly, run `.\scripts\deploy.ps1 -DryRun`. It runs only the read-only checks, prints every step, and says whether a real run would refuse and why. A database change (migration) runs by itself when the app starts.

If you ever deploy by hand, do the same things in the same order: `fly ssh console -u node -C "npm run backup"`, then `fly deploy --ha=false`, then open `https://studentsuccessadvisor.com/healthz` and look for `ok`.

**Roll back a bad deploy:** `fly releases --image` lists earlier images; deploy the last good one with `fly deploy --image <image> --ha=false`. The database only moves forward, so if the bad release changed it, restore the backup you made before deploying ([deploy.md](deploy.md), section 5).

## 2. Secrets and settings

| What                                                    | Where                 | How to change                                                                   |
| ------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------- |
| `APP_ENCRYPTION_KEY`                                    | Fly secret            | `fly secrets set APP_ENCRYPTION_KEY=...` (keep a copy in your password manager) |
| `RESEND_API_KEY`                                        | Fly secret            | `fly secrets set RESEND_API_KEY=...`                                            |
| `APP_URL`, `EMAIL_FROM`, `ALLOW_SIGNUPS`, `TRUST_PROXY` | `[env]` in `fly.toml` | Edit, commit, `fly deploy --ha=false`                                           |
| Who can sign up                                         | **Owner → Platform → Site**      | Takes effect at once; wins over `ALLOW_SIGNUPS`                                 |

`fly secrets list` shows which secrets are set, never their values. Setting a secret restarts the app by itself.

## 3. Email (Resend)

The site sends two emails: "confirm your email" after sign-up and "reset your password". They go through [Resend](https://resend.com) (free up to 3,000 a month).

1. **Buy a domain** (for example at Cloudflare or Namecheap, about $10 a year).
2. **Create a Resend account**, open **Domains → Add domain**, and enter the domain. A subdomain such as `mail.yourdomain.com` keeps the email records apart from the website's.
3. **Add the DNS records Resend shows** (an MX record and TXT records for SPF and DKIM) at your domain registrar. Wait until Resend marks the domain **Verified**; usually minutes, up to a day.
4. **Make an API key:** in Resend, **API Keys → Create API key** with **Sending access**, limited to that domain. Copy it, then:
   ```powershell
   fly secrets set RESEND_API_KEY=PASTE_KEY
   ```
5. **Set the sender** in `fly.toml` under `[env]` (remove the `#`), commit, and deploy:
   ```toml
   EMAIL_FROM = "Student Success Advisor <no-reply@mail.yourdomain.com>"
   ```
6. **Test it:** sign up with a second email address of yours, confirm it from the email, then use **Forgot password?** with it. **Owner → Platform → Site** shows "Email sending: Set up".

Until the domain is verified, Resend's test sender only delivers to the email address you signed up to Resend with, so other people's confirmation emails won't arrive. Your own account is already confirmed, so you're never locked out. While email isn't working, you can let someone in from **Owner → People → Manage → Mark email confirmed**.

If emails don't arrive: check `fly logs` for `[email] Resend refused the message` (it gives Resend's reason, such as an unverified domain), and the **Emails** log in Resend's dashboard.

### Phone alerts (VAPID keys)

Phone alerts are signed with a key pair. Make one once, then set it as Fly secrets (the public key is shown to browsers; keep the private one secret):

```powershell
node -e "const k=require('web-push').generateVAPIDKeys();console.log('VAPID_PUBLIC_KEY='+k.publicKey);console.log('VAPID_PRIVATE_KEY='+k.privateKey)"
fly secrets set -a ssadvisor VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:you@example.com
```

Without the keys the Settings card is hidden and nothing is sent. Changing the keys later stops every existing device until its owner turns alerts off and on again.

## 4. Use your own domain for the site (optional)

```powershell
fly certs add app.yourdomain.com
fly certs show app.yourdomain.com
```

Add the DNS records `fly certs show` asks for (a CNAME to `ssadvisor.fly.dev`, or A/AAAA records), with Cloudflare's proxy **off** (grey cloud, DNS only). When the certificate says **Issued**, change `APP_URL` in `fly.toml` to the new address and deploy, so email links point to it.

**This site's setup (done 2026-12-06):** `studentsuccessadvisor.com` has an A record (`66.241.124.43`) and an AAAA record (`2a09:8280:1::23a:18d:0`), and `www` is a CNAME to `58ekr1q.ssadvisor.fly.dev`, all DNS only. `APP_URL` is `https://studentsuccessadvisor.com`, and `REDIRECT_FROM_HOSTS` sends visitors on `ssadvisor.fly.dev` and `www.` to it, keeping the page they asked for. To turn the redirect off, delete the `REDIRECT_FROM_HOSTS` line and deploy. Some school and work networks block newly registered domains for a while; test from a phone on mobile data if it won't load on campus.

## 5. The Admin page

Admins see **Admin** in the menu. The first account is the admin.

- **Users:** every account, with whether its email is confirmed, sign-up date, last active and number of courses. **Manage** on a row can:
  - resend the confirmation email, or mark the email confirmed
  - email a password reset link, or make a one-time password to hand over yourself
  - make or remove an admin
  - turn the account off (signs them out and blocks sign-in) or back on
  - delete the account and all of its data (type the username to confirm)

  You can't turn off, demote or delete your own account here, and the last admin can't be removed.

- **Site:** who can sign up (open, invite only or closed), invite codes, counts, whether email is set up, the latest backup, and a log of what admins did.

**Locked out of the Admin page?** Make an account admin from the server:

```powershell
fly ssh console -u node -C "npm run admin -- grant <username>"
```

**Lost the phone and the recovery codes for two-step sign-in?** Turn it off for that account from the server (it also signs the account out everywhere), then sign in with the password and set it up again in Settings → You:

```powershell
fly ssh console -u node -C "npm run admin -- mfa-off <username>"
```

(`revoke` and `list` work the same way.)

## 6. If sign-ups get abused

1. **Owner → Platform → Site → Who can sign up → Invite only** (or **Closed**). This takes effect immediately.
2. **Owner → People:** turn off or delete the junk accounts. Accounts that never confirm their email are removed by themselves after 7 days.
3. Limits already in place, per connection: 10 sign-up attempts an hour, 20 wrong passwords per 15 minutes, 1 confirmation email a minute per account, and 3 reset emails an hour per address.

## 7. Cost and usage

- **Fly:** `fly dashboard` opens billing and metrics. One `shared-cpu-1x` 1 GB machine plus a 1 GB volume is a few dollars a month. Don't add machines: the app must run on exactly one (see [deploy.md](deploy.md)).
- **Resend:** the free plan's 3,000 emails a month (100 a day) is plenty for sign-ups and resets.
- **Gemini (the AI):** a student's own free Google key costs you nothing. Students without one use the site's key (`HOSTED_GEMINI_API_KEY`), limited to 20 Advisor questions a day and 5 PDF reads a week each, and 3,000 uses a month across the site by default. A school can supply its own key, with a monthly allowance per student.
- **Disk:** `fly ssh console -u node -C "df -h /app/data"`. If it gets full, grow it with `fly volumes extend <volume-id> --size 3`.

## 7a. An outside monitor (so you hear when the site is down)

The site's own alerts run inside the app, so they can't tell you the app is down. A free outside service can. You make the account; nothing in the app signs up for anything.

**What to watch:** `https://studentsuccessadvisor.com/healthz`. It returns `ok` (HTTP 200) when the app can read its database, and 503 when it can't. It says nothing else and is open to anyone, so it is safe to monitor. If the custom domain ever changes, watch the new address; the Owner → Platform → Site page shows the current one.

**Which service** (free plans, checked 2026-12-09; look at the current limits before you sign up):

- **UptimeRobot:** checks every 5 minutes, up to 50 monitors, email alerts. Its terms may limit the free plan to personal, non-commercial use, so read them. Fine for a student project that makes no money.
- **Better Stack (Uptime):** checks every 3 minutes, up to 10 monitors, email and Slack alerts, and one public status page.

Either is enough. Neither free plan checks every minute; 3 to 5 minutes is fine here.

**Steps (either service):**

1. Sign up with your own email.
2. Add a monitor: type **HTTP(S)** (or "URL"), URL `https://studentsuccessadvisor.com/healthz`, interval as short as the free plan allows.
3. Set it to alert when the status code isn't 200, or the page doesn't contain `ok` if you want a keyword check. Send alerts to your email. For a text message, use your carrier's email-to-text address (for example `<number>@vtext.com`) as a second alert contact.
4. Set the alert to fire after 2 failed checks in a row, so a restart during a deploy (about 30 seconds) doesn't wake you.
5. Paste the monitor's page link into **Owner → Platform → Site → External monitor**, so the Admin page can open it for you.
6. Test it: briefly point the monitor at `https://studentsuccessadvisor.com/healthz-test` (a 404), confirm the alert email arrives, then set it back.

**Also worth doing:** the monitor only sees the app from outside. The Owner → Platform → Site health tiles still cover what the monitor can't (backups, email, sync errors).

## 7b. For schools

Owner → Institutions is where a school is set up. Nothing changes for anyone until an admin makes a school invite and turns an advisor view on.

0. **Requests:** a school that asks at `/pilot` appears under **Owner → Requests**. Approve it (check the seats), then email the invite to its primary Administrator. The link works once for 14 days.
1. **Make the school,** then a one-use invite code (students who sign up with it are covered by the school), and set its seat limit and email domains.
2. **Staff:** on the Advisors tab, add each advisor or Administrator by email. It makes a staff account (no student record, so the email must not already be a student account) and shows a one-time password, shown once, that they change at first sign-in. Advisors see `/advising` only while the school's advisor view is on and its license has not ended. Before the deploy that ships this, back up the database: it rebuilds the `accounts` table once on start (see `docs/deploy.md`).
3. **Turn the advisor view on** only after the data agreement with the school is signed (the switch asks you to confirm). Students see what advisors can see on Settings → Privacy.
4. **Connections** (optional): Microsoft sign-in, the school's Canvas address, a Workday report, and a school Gemini key with a monthly cap per student. None has been tried against a real school yet. The school's IT contact can enter these through a private setup link.
5. **Ending a license** turns the school's students back into individuals, who keep their data.

More: `docs/org/README.md`. The Privacy and Terms pages describe this to students; never change them without Matt's approved draft.

## 8. Quick reference

| Need                | Command                                                           |
| ------------------- | ----------------------------------------------------------------- |
| Deploy              | `.\scripts\deploy.ps1` (from master; `-DryRun` to preview)          |
| Logs (live)         | `fly logs`                                                        |
| Status              | `fly status`                                                      |
| Shell on the server | `fly ssh console -u node`                                         |
| Back up now         | `fly ssh console -u node -C "npm run backup"`                     |
| List backups        | `fly ssh console -u node -C "ls /app/data/backups"`               |
| Volume snapshots    | `fly volumes list`, then `fly volumes snapshots list <volume-id>` |
| Restart             | `fly apps restart ssadvisor`                                      |
