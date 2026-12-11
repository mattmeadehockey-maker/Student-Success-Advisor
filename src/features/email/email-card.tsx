import { saveEmailSettings, pauseEmail, unsubscribeEverything } from "./actions";
import { CADENCE_INFO, CADENCES } from "./kinds";
import type { EmailView } from "./preferences";
import { Button } from "@/shared/ui/button";
import { nativeSelectClass } from "@/shared/ui/native-select";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const hourLabel = (h: number) => `${h % 12 === 0 ? 12 : h % 12}:00 ${h < 12 ? "am" : "pm"}`;

/** Settings → Alerts → Email: the student's own controls for how much email they get. */
export function EmailCard({ view, timeZone }: { view: EmailView; timeZone: string }) {
  const when = (d: Date) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone }).format(d);
  return (
    <div className="space-y-5">
      {view.unsubscribedAt && (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm">
          You unsubscribed on {when(view.unsubscribedAt)}, so only account emails (like password resets) reach you.
          Saving the choices below turns email back on.
        </p>
      )}
      {view.pausedUntil && (
        <form action={pauseEmail} className="flex flex-wrap items-center gap-3 rounded-lg bg-muted px-3 py-2 text-sm">
          <span>Paused until {when(view.pausedUntil)}.</span>
          <input type="hidden" name="days" value="0" />
          <Button type="submit" variant="outline" size="sm">
            Resume now
          </Button>
        </form>
      )}
      <form action={saveEmailSettings} className="space-y-5">
        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-medium">How often</legend>
          {CADENCES.map((c) => (
            <label key={c} className="flex items-start gap-3 text-sm">
              <input
                type="radio"
                name="cadence"
                value={c}
                defaultChecked={view.cadence === c}
                className="mt-1 size-4"
              />
              <span>
                <span className="font-medium">{CADENCE_INFO[c].label}</span>
                <span className="block text-xs text-muted-foreground">{CADENCE_INFO[c].description}</span>
              </span>
            </label>
          ))}
          {view.cadenceSource === "auto" && (
            <p className="text-xs text-muted-foreground">
              We lowered this for you because the emails weren&apos;t being opened.
            </p>
          )}
        </fieldset>
        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-medium">What to send</legend>
          {view.groups.map((g) => (
            <label key={g.group} className="flex items-start gap-3 text-sm">
              <input type="checkbox" name="group" value={g.group} defaultChecked={g.on} className="mt-1 size-4" />
              <span>
                <span className="font-medium">{g.label}</span>
                <span className="block text-xs text-muted-foreground">{g.description}</span>
              </span>
            </label>
          ))}
          <label className="flex items-start gap-3 text-sm opacity-70">
            <input type="checkbox" checked disabled className="mt-1 size-4" />
            <span>
              <span className="font-medium">Account and security</span>
              <span className="block text-xs text-muted-foreground">
                Password resets, confirming your email, and a broken Canvas connection. Always on.
              </span>
            </span>
          </label>
        </fieldset>
        <div className="space-y-1">
          <p className="text-sm font-medium">Weekly recap arrives</p>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <select
              name="recapDay"
              defaultValue={view.recapDay}
              className={nativeSelectClass}
              aria-label="Day of the week"
            >
              {DAYS.map((d, i) => (
                <option key={d} value={i}>
                  {d}
                </option>
              ))}
            </select>
            <span>around</span>
            <select
              name="recapHour"
              defaultValue={view.recapHour}
              className={nativeSelectClass}
              aria-label="Time of day"
            >
              {Array.from({ length: 16 }, (_, i) => i + 6).map((h) => (
                <option key={h} value={h}>
                  {hourLabel(h)}
                </option>
              ))}
            </select>
            <span className="text-xs text-muted-foreground">({timeZone.replace("_", " ")})</span>
          </div>
        </div>
        <Button type="submit">Save email choices</Button>
      </form>
      {!view.pausedUntil && (
        <form action={pauseEmail} className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-medium">Need a break?</span>
          <select name="days" defaultValue="7" className={nativeSelectClass} aria-label="Pause length">
            <option value="7">1 week</option>
            <option value="30">1 month</option>
            <option value="120">Until the semester ends</option>
          </select>
          <Button type="submit" variant="outline" size="sm">
            Pause email
          </Button>
        </form>
      )}
      {view.recent.length > 0 && (
        <div>
          <p className="mb-1 text-sm font-medium">Recent emails</p>
          <ul className="space-y-1 text-xs text-muted-foreground">
            {view.recent.map((r, i) => (
              <li key={i}>
                {when(r.at)}: {r.subject}
              </li>
            ))}
          </ul>
        </div>
      )}
      {!view.unsubscribedAt && (
        <form action={unsubscribeEverything}>
          <Button type="submit" variant="ghost" size="sm" className="text-muted-foreground">
            Unsubscribe from everything
          </Button>
        </form>
      )}
    </div>
  );
}
