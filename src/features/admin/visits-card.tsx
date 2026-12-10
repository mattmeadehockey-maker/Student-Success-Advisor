import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import type { VisitSummary } from "@/shared/usage/visits";

const NAMES: Record<string, string> = {
  "/welcome": "Landing page",
  "/babson": "Babson page",
  "/signup": "Sign-up form",
  "/login": "Sign-in form",
};
const sourceName = (s: string) =>
  s === "direct" ? "Direct, or no referrer" : s.startsWith("ref:") ? `Code: ${s.slice(4)}` : s.replace(/^site:/, "");

/** Who looks at the public pages: counts only, no cookies or addresses. Fills the gap signed-out visitors leave. */
export function VisitsCard({ visits }: { visits: VisitSummary }) {
  const pageViews = (p: string) => visits.pages.find((r) => r.page === p);
  const { signups } = visits;
  const landing = (pageViews("/welcome")?.last30 ?? 0) + (pageViews("/babson")?.last30 ?? 0);
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>Visits to the public pages</CardTitle>
        <CardDescription className="text-xs">
          Counted on our own server: one per page per browser tab, no cookies, addresses or visitor IDs. Crawlers and
          link previews are left out, and so are people whose browser blocks scripts.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-muted-foreground">
              <th scope="col" className="pb-1 text-left font-normal">
                Page
              </th>
              <th scope="col" className="pb-1 text-right font-normal">
                7 days
              </th>
              <th scope="col" className="pb-1 text-right font-normal">
                30 days
              </th>
            </tr>
          </thead>
          <tbody>
            {visits.pages.map((r) => (
              <tr key={r.page} className="border-t">
                <th scope="row" className="py-1 text-left font-normal">
                  {NAMES[r.page]}
                </th>
                <td className="py-1 text-right tabular-nums">{r.last7}</td>
                <td className="py-1 text-right tabular-nums">{r.last30}</td>
              </tr>
            ))}
            <tr className="border-t">
              <th scope="row" className="py-1 text-left font-normal">
                Accounts created
              </th>
              <td className="py-1 text-right tabular-nums">{signups.last7}</td>
              <td className="py-1 text-right tabular-nums">{signups.last30}</td>
            </tr>
          </tbody>
        </table>
        {landing >= 20 && (
          <p className="text-xs text-muted-foreground">
            {signups.last30} of {landing} landing-page visits in 30 days ended in an account (
            {Math.round((signups.last30 / landing) * 100)}%). A rough guide: some accounts come from a link that skipped
            the landing page.
          </p>
        )}
        <div>
          <h3 className="mb-1 text-xs text-muted-foreground">Where visits came from, last 30 days</h3>
          {visits.sources.length === 0 ? (
            <p className="text-sm text-muted-foreground">No visits yet.</p>
          ) : (
            <ul className="space-y-0.5 text-sm">
              {visits.sources.map((s) => (
                <li key={s.source} className="flex justify-between gap-3 border-t py-1">
                  <span className="truncate">{sourceName(s.source)}</span>
                  <span className="tabular-nums">{s.last30}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
