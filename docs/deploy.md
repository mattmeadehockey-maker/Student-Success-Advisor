# Running it on Fly.io

> **Note (Dec 2026):** PDFs (syllabi, transcripts) are now read by Google Gemini with each student's own free key, and the plan features also run on Gemini; mentions of Claude/Anthropic below describe earlier decisions. Paths such as `src/lib/...` predate the move to `src/features` and `src/shared`.

One small always-on machine runs the app, with a disk (a Fly _volume_) that holds the database, uploaded PDFs and backups. People sign up at `https://<your-app>.fly.dev` and confirm their email. **For day-to-day running (shipping updates, email, your own domain, the Admin page) see [running-the-site.md](running-the-site.md).** Rough cost: a 1 GB shared machine plus a 1 GB volume is a few dollars a month; check [Fly's pricing](https://fly.io/docs/about/pricing/) for today's numbers.

The rules the setup follows, so you don't undo them by accident:

- **One machine only.** The app keeps its sign-in limits and sync locks in memory and uses a single SQLite file. Never scale to two machines or let it stop when idle (`fly.toml` already says so; deploy with `--ha=false`).
- **The encryption key lives in Fly's secret store, not on the disk.** Saved Canvas links, Canvas tokens and Claude keys are encrypted with `APP_ENCRYPTION_KEY`. A stolen backup then has the ciphertext without the key.
- **You can read everyone's data** (it's your server). Tell friends that; the Account page already says so.

## 1. One-time setup (about 15 minutes)

1. **Install the Fly command-line tool** and create your account. Creating the account and adding a payment card are yours to do:
   ```powershell
   iwr https://fly.io/install.ps1 -useb | iex
   fly auth signup
   ```
   (Already have an account? `fly auth login`.)
2. **Pick a name.** Fly app names are global, so edit the first line of `fly.toml` to something unique, like `app = "ssadvisor"`. Change `primary_region` if you want a different place (`fly platform regions` lists them; `ewr` is Secaucus, New Jersey, the closest to Boston; Fly has no Boston region now).
3. **Create the app and its disk.** Snapshots (Fly's own daily copies of the disk) are kept 5 days by default; 30 is better, so set it with the disk's id from `fly volumes list`:
   ```powershell
   fly apps create ssadvisor
   fly volumes create data --region ewr --size 1
   fly volumes list
   fly volumes update VOLUME_ID --snapshot-retention 30
   ```
4. **Make the encryption key and save it in your password manager before anything else.** Losing it means every saved Canvas link, Canvas token and Claude key becomes unreadable and people have to paste them again (nothing else is lost).
   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
   ```
   Then give it to Fly (paste the key in place of `PASTE_KEY`):
   ```powershell
   fly secrets set APP_ENCRYPTION_KEY=PASTE_KEY
   ```
   Don't set `ANTHROPIC_API_KEY` or any `CANVAS_*` variable on the server: each person pastes their own in Settings.
5. **Deploy:**
   ```powershell
   fly deploy --ha=false
   ```
   The first build takes a few minutes. Then open `https://ssadvisor.fly.dev/healthz`; it should say `ok`.

## 2. First sign-in

The server starts empty. Open the site and **Create an account**: the first account needs no invite code or email confirmation, becomes yours, and is the admin. Everyone after confirms their email (and needs a code while sign-ups are invite only).

**Want your current data on the server?** Do this _before_ creating the account. Your local database comes across with your username and password; only saved Canvas and Claude keys have to be pasted again, because the server's key differs from your laptop's.

```powershell
# on your computer, in the project folder: a consistent copy of the database
npm run backup
# upload it (the sftp shell opens; type the three lines, then exit)
fly ssh sftp shell
  put data/backups/app-YYYY-MM-DD.db /app/data/backups/app-YYYY-MM-DD.db
  exit
# tell the server to start from it
fly ssh console -u node -C "sh -c 'echo app-YYYY-MM-DD.db > /app/data/RESTORE_FROM'"
fly apps restart ssadvisor
```

(Use today's date for `YYYY-MM-DD`.) The PDFs you uploaded are separate files. Bundle and unpack them:

```powershell
tar czf uploads.tgz -C data uploads
fly ssh sftp shell
  put uploads.tgz /app/data/uploads.tgz
  exit
fly ssh console -C "sh -c 'tar xzf /app/data/uploads.tgz -C /app/data && rm /app/data/uploads.tgz && chown -R node:node /app/data'"
```

## 3. Who can sign up

Sign-ups are open by default (`ALLOW_SIGNUPS = "open"` in `fly.toml`). Change it any time on **Admin → Site** (open, invite only, closed); that takes effect at once and wins over `fly.toml`. Invite codes are made on the same page, or from the command line:

```powershell
fly ssh console -u node -C "npm run invite -- create Sam"
```

Always add `-u node` to these commands: running them as root could leave root-owned files on the disk that the app can't open.

## 4. Everyday commands

| Need                          | Command                                                                                                                                                                                             |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Is it up?                     | `fly status`, `fly logs`                                                                                                                                                                            |
| Someone forgot their password | They use **Forgot password?** on the sign-in page. Or Admin → Users → Manage → email a reset link / make a one-time password. Or `fly ssh console -u node -C "npm run account:reset -- <username>"` |
| Ship new code                 | `fly ssh console -u node -C "npm run backup"` first, then `fly deploy --ha=false`                                                                                                                   |
| Roll back a bad deploy        | `fly releases`, then `fly deploy --image <the earlier image> --ha=false`. The database only ever moves forward, so if the bad release changed it, restore a backup too (section 5).                 |
| Look at the disk              | `fly ssh console -u node -C "ls -la /app/data"`                                                                                                                                                     |

Fly's proxy and the app don't record request bodies, so passwords and tokens never reach the logs. Keep it that way: don't add request logging.

## 5. Backups and restoring

Three layers, because each covers something the others don't:

| Layer                                  | Made                                                            | Kept                  | Covers                                     |
| -------------------------------------- | --------------------------------------------------------------- | --------------------- | ------------------------------------------ |
| Database copies in `/app/data/backups` | The app makes one every day (`VACUUM INTO`, safe while it runs) | newest 7, on the disk | a bad deploy, a deleted account, a mistake |
| Fly volume snapshots                   | Fly, daily                                                      | 30 days (set above)   | the disk itself failing                    |
| A copy on **your** computer            | You, with the commands below                                    | until you delete it   | Fly itself being the problem               |

**Pull a copy to your computer** (do this now and then, for example monthly, and before anything risky):

```powershell
fly ssh console -u node -C "ls /app/data/backups"
fly ssh sftp get /app/data/backups/app-YYYY-MM-DD.db offsite-app-YYYY-MM-DD.db
fly ssh console -u node -C "tar czf /app/data/uploads.tgz -C /app/data uploads"
fly ssh sftp get /app/data/uploads.tgz offsite-uploads.tgz
fly ssh console -u node -C "rm /app/data/uploads.tgz"
```

Keep these somewhere private: they contain everyone's data (saved keys inside are encrypted, but grades and syllabi are not).

**Restore a database copy** (from the server's folder, or one you uploaded with `sftp put` into `/app/data/backups/` under its `app-YYYY-MM-DD.db` name):

```powershell
fly ssh console -u node -C "sh -c 'echo app-YYYY-MM-DD.db > /app/data/RESTORE_FROM'"
fly apps restart ssadvisor
fly logs
```

The log says `Restored app-YYYY-MM-DD.db`. The database it replaced is kept in `/app/data/replaced/`, never deleted. Everyone's sessions inside that copy come back too.

**Test a restore once** before you rely on it: make a backup, then restore it as above and sign in. Do it while you're the only user.

Restoring a whole volume snapshot is `fly volumes snapshots list <volume-id>` then `fly volumes create data --snapshot-id <id> ...`; see [Fly's snapshot docs](https://fly.io/docs/volumes/snapshots/).

## 6. Know when it's down

Fly restarts the app if `/healthz` stops answering. To be told, add a free monitor (for example UptimeRobot) that checks `https://ssadvisor.fly.dev/healthz` every 5 minutes and emails you.

## 7. If something goes wrong

- **Site won't load:** `fly status`, then `fly logs`. A crash loop right after a deploy: roll back (section 4).
- **"Server error" only on sign-in:** the disk may be full. `fly ssh console -u node -C "df -h /app/data"`; grow it with `fly volumes extend <volume-id> --size 3`.
- **Can't remember the key:** if it's lost and nobody has the secret, saved Canvas/Claude connections must be pasted again. Set a new key with `fly secrets set APP_ENCRYPTION_KEY=...`; everything else still works.
- **Slow or out-of-memory restarts:** raise `memory` in `fly.toml` (`[[vm]]`) and redeploy.
