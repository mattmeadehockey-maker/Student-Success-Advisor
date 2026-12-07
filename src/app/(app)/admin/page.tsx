import Link from "next/link";
import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { requireAdmin } from "@/shared/auth/admin";
import { listUsers } from "@/shared/auth/admin-store";
import { getCurrentStudent } from "@/shared/data/courses";
import { CLASS_YEAR_LABELS, HEARD_FROM_LABELS } from "@/features/home/lib/profile";
import { USAGE_LABELS } from "@/shared/usage/usage";
import { nativeSelectClass } from "@/shared/ui/native-select";
import { db } from "@/shared/db/client";
import { ManageUser } from "@/features/admin/admin-forms";
import { Badge } from "@/shared/ui/badge";
import { Button, buttonVariants } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/ui/table";

export default function AdminUsersPage({ searchParams }: PageProps<"/admin">) {
  return (
    <Suspense fallback={<Loading label="accounts" />}>
      <Users searchParams={searchParams} />
    </Suspense>
  );
}

function when(d: Date | null, timeZone: string): string {
  if (!d) return "never";
  return d.toLocaleDateString("en-US", { timeZone, month: "short", day: "numeric", year: "numeric" });
}

const param = (v: string | string[] | undefined, max = 100) => (typeof v === "string" ? v.slice(0, max) : "");

const STEP_LABELS = {
  timezone: "Time zone",
  canvas: "Course site",
  claude: "Gemini key",
  syllabus: "Syllabus",
} as const;

async function Users({ searchParams }: { searchParams: PageProps<"/admin">["searchParams"] }) {
  const me = await requireAdmin();
  const { timezone } = await getCurrentStudent();
  const sp = await searchParams;
  const filter = {
    search: param(sp.q),
    school: param(sp.school),
    classYear: param(sp.year, 20),
    heardFrom: param(sp.heard, 20),
  };
  const search = filter.search;
  const everyone = listUsers(db);
  // One option per school, ignoring case ("Babson" and "babson" are the same school).
  const schoolByKey = new Map<string, string>();
  for (const u of everyone) {
    const name = u.profile.school?.trim();
    if (name && !schoolByKey.has(name.toLowerCase())) schoolByKey.set(name.toLowerCase(), name);
  }
  const schools = [...schoolByKey.values()].sort((a, b) => a.localeCompare(b));
  const users = listUsers(db, filter);
  const filtered = Boolean(search || filter.school || filter.classYear || filter.heardFrom);
  const selectClass = `${nativeSelectClass} h-8`;

  return (
    <section className="space-y-3" aria-label="Accounts">
      <form method="get" className="flex flex-wrap items-end gap-2" role="search">
        <label className="space-y-1 text-xs">
          <span className="block">Search</span>
          <Input
            id="q"
            name="q"
            defaultValue={search}
            placeholder="Name, username, email, school, major, invite"
            className="h-8 w-64"
          />
        </label>
        <label className="space-y-1 text-xs">
          <span className="block">School</span>
          <select name="school" defaultValue={filter.school} className={selectClass}>
            <option value="">Any</option>
            {schools.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs">
          <span className="block">Year</span>
          <select name="year" defaultValue={filter.classYear} className={selectClass}>
            <option value="">Any</option>
            {Object.entries(CLASS_YEAR_LABELS).map(([v, label]) => (
              <option key={v} value={v}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs">
          <span className="block">Heard from</span>
          <select name="heard" defaultValue={filter.heardFrom} className={selectClass}>
            <option value="">Any</option>
            {Object.entries(HEARD_FROM_LABELS).map(([v, label]) => (
              <option key={v} value={v}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" size="sm" variant="outline">
          Filter
        </Button>
        {filtered && (
          <Link href="/admin" className={buttonVariants({ size: "sm", variant: "ghost" })}>
            Clear
          </Link>
        )}
      </form>
      <p className="text-xs text-muted-foreground">
        {users.length} account{users.length === 1 ? "" : "s"}
        {filtered ? " matching" : ""}. Sign-ups that never confirm their email are removed after 7 days. About-you
        answers are optional, so many will be blank.
      </p>
      <div className="overflow-x-auto rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Username</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>About</TableHead>
              <TableHead>Found us</TableHead>
              <TableHead>Setup</TableHead>
              <TableHead>Signed up</TableHead>
              <TableHead>Last active</TableHead>
              <TableHead className="text-right">Courses</TableHead>
              <TableHead className="text-right">Days used (30d)</TableHead>
              <TableHead>
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((u) => (
              <TableRow key={u.id} className="align-top">
                <TableCell className="font-medium">
                  {u.fullName ?? u.username}
                  {u.fullName && <span className="ml-1 text-xs font-normal text-muted-foreground">@{u.username}</span>}
                  {u.id === me.accountId && <span className="ml-1 text-xs text-muted-foreground">(you)</span>}
                  <div className="max-w-56 truncate text-xs font-normal text-muted-foreground" title={u.email}>
                    {u.email}
                  </div>
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {u.disabled ? (
                      <Badge variant="destructive">Off</Badge>
                    ) : u.verified ? (
                      <Badge variant="secondary">Confirmed</Badge>
                    ) : (
                      <Badge variant="outline">Unconfirmed</Badge>
                    )}
                    {u.isAdmin && <Badge>Admin</Badge>}
                  </div>
                </TableCell>
                <TableCell className="max-w-48 text-xs">
                  {u.profile.status === "answered" ? (
                    <>
                      <div>
                        {[
                          u.profile.school,
                          u.profile.classYear &&
                            CLASS_YEAR_LABELS[u.profile.classYear as keyof typeof CLASS_YEAR_LABELS],
                        ]
                          .filter(Boolean)
                          .join(" · ") || "—"}
                      </div>
                      <div className="text-muted-foreground">
                        {[u.profile.major, u.profile.expectedGraduation && `grad ${u.profile.expectedGraduation}`]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                    </>
                  ) : (
                    <span className="text-muted-foreground">
                      {u.profile.status === "skipped" ? "Skipped" : "Not asked yet"}
                    </span>
                  )}
                </TableCell>
                <TableCell className="max-w-44 text-xs">
                  {u.inviteLabel && <div>Invite: {u.inviteLabel}</div>}
                  {u.profile.heardFrom && (
                    <div className="text-muted-foreground">
                      {HEARD_FROM_LABELS[u.profile.heardFrom as keyof typeof HEARD_FROM_LABELS]}
                      {u.profile.heardFromNote ? `: ${u.profile.heardFromNote}` : ""}
                    </div>
                  )}
                  {!u.inviteLabel && !u.profile.heardFrom && <span className="text-muted-foreground">—</span>}
                </TableCell>
                <TableCell className="text-xs">
                  <details>
                    <summary className="cursor-pointer tabular-nums">{u.setupDone} of 4</summary>
                    <ul className="mt-1 space-y-0.5">
                      {(Object.keys(STEP_LABELS) as (keyof typeof STEP_LABELS)[]).map((k) => (
                        <li key={k} className={u.setup[k] ? "" : "text-muted-foreground"}>
                          {u.setup[k] ? "✓" : "○"} {STEP_LABELS[k]}
                        </li>
                      ))}
                      <li className="pt-1 text-muted-foreground">
                        {u.syllabiConfirmed} syllab{u.syllabiConfirmed === 1 ? "us" : "i"} ·{" "}
                        {u.transcriptApplied ? "transcript added" : "no transcript"}
                      </li>
                      <li className="text-muted-foreground">Canvas synced: {when(u.lastCanvasSync, timezone)}</li>
                      <li className="text-muted-foreground">Time zone: {u.timezone}</li>
                      {Object.entries(u.lastUsed).length > 0 && (
                        <li className="pt-1 text-muted-foreground">
                          Last used:{" "}
                          {Object.entries(u.lastUsed)
                            .map(([k, day]) => `${USAGE_LABELS[k as keyof typeof USAGE_LABELS]} ${day}`)
                            .join(", ")}
                        </li>
                      )}
                    </ul>
                  </details>
                </TableCell>
                <TableCell>{when(u.createdAt, timezone)}</TableCell>
                <TableCell>{when(u.lastActive, timezone)}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {u.courseCount}
                  {u.semesterCount > 1 && (
                    <span className="block text-xs text-muted-foreground">{u.semesterCount} semesters</span>
                  )}
                </TableCell>
                <TableCell className="text-right tabular-nums">{u.activeDays30}</TableCell>
                <TableCell>
                  <ManageUser
                    user={{
                      id: u.id,
                      username: u.username,
                      verified: u.verified,
                      isAdmin: u.isAdmin,
                      disabled: u.disabled,
                      self: u.id === me.accountId,
                    }}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}
