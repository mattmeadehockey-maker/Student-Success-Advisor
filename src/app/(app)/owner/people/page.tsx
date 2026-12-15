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
import { EmailControls, UserActions } from "@/features/admin/admin-forms";
import { MoveToInstitutionForm } from "@/features/admin/institution-forms";
import { listInstitutions } from "@/shared/institution/institutions";
import { getEmailView } from "@/features/email/preferences";
import { getSegment, SIGNAL_LABELS, STAGE_LABELS } from "@/features/email/segments";
import { tagsByStudent } from "@/features/email/tags";
import { UserRow } from "@/features/admin/user-row";
import { Badge } from "@/shared/ui/badge";
import { Button, buttonVariants } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Table, TableHead, TableHeader, TableRow } from "@/shared/ui/table";

export default function AdminUsersPage({ searchParams }: PageProps<"/owner/people">) {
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
  gemini: "Gemini key",
  syllabus: "Syllabus",
} as const;

async function Users({ searchParams }: { searchParams: PageProps<"/owner/people">["searchParams"] }) {
  const me = await requireAdmin();
  const { timezone } = await getCurrentStudent();
  const sp = await searchParams;
  const filter = {
    search: param(sp.q),
    school: param(sp.school),
    classYear: param(sp.year, 20),
    heardFrom: param(sp.heard, 20),
    scope: param(sp.org, 80),
  };
  const search = filter.search;
  const everyone = listUsers(db);
  // One option per school, ignoring case ("Babson" and "babson" are the same school).
  const schoolByKey = new Map<string, string>();
  for (const u of everyone) {
    const name = u.profile.school?.trim();
    if (name && !schoolByKey.has(name.toLowerCase())) schoolByKey.set(name.toLowerCase(), name);
  }
  const orgs = listInstitutions(db).filter((s) => s.status !== "ended");
  const schools = [...schoolByKey.values()].sort((a, b) => a.localeCompare(b));
  const users = listUsers(db, filter);
  const tags = tagsByStudent(db);
  const now = new Date();
  const segments = new Map(users.map((u) => [u.studentId, getSegment(db, u.studentId, now)]));
  const filtered = Boolean(search || filter.school || filter.scope || filter.classYear || filter.heardFrom);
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
          <span className="block">Organization</span>
          <select name="org" defaultValue={filter.scope} className={selectClass}>
            <option value="">Any</option>
            <option value="individual">Individual (no institution)</option>
            {listInstitutions(db).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs">
          <span className="block">School they wrote</span>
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
          <Link href="/owner/people" className={buttonVariants({ size: "sm", variant: "ghost" })}>
            Clear
          </Link>
        )}
      </form>
      <p className="text-xs text-muted-foreground">
        {users.length} account{users.length === 1 ? "" : "s"}
        {filtered ? " matching" : ""}. Sign-ups that never confirm their email are removed after 7 days. About-you
        answers are optional, so many will be blank.
      </p>
      <div className="rounded-md border">
        <Table className="table-fixed">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Person</TableHead>
              <TableHead className="w-28">Status</TableHead>
              <TableHead className="w-28">Last active</TableHead>
              <TableHead className="hidden w-20 text-right lg:table-cell">Courses</TableHead>
              <TableHead className="hidden w-28 text-right lg:table-cell">Days used (30d)</TableHead>
            </TableRow>
          </TableHeader>
          {users.map((u) => (
            <UserRow
              key={u.id}
              label={u.fullName ?? u.username}
              person={
                <>
                  <div className="font-medium">
                    {u.fullName ?? u.username}
                    {u.fullName && (
                      <span className="ml-1 text-xs font-normal text-muted-foreground">@{u.username}</span>
                    )}
                    {u.id === me.accountId && <span className="ml-1 text-xs text-muted-foreground">(you)</span>}
                  </div>
                  <div className="text-xs [overflow-wrap:anywhere] text-muted-foreground">{u.email}</div>
                </>
              }
              cells={
                <>
                  <td className="p-2">
                    <div className="flex flex-wrap gap-1">
                      {u.disabled ? (
                        <Badge variant="destructive">Off</Badge>
                      ) : u.verified ? (
                        <Badge variant="secondary">Confirmed</Badge>
                      ) : (
                        <Badge variant="outline">Unconfirmed</Badge>
                      )}
                      {u.isAdmin && <Badge>Admin</Badge>}
                      {u.institutionName && <Badge variant="outline">{u.institutionName}</Badge>}
                      {segments.get(u.studentId) && (
                        <Badge variant="outline">{STAGE_LABELS[segments.get(u.studentId)!.stage]}</Badge>
                      )}
                      {(tags.get(u.studentId) ?? []).map((t) => (
                        <Badge key={t} variant="outline" className="font-normal">
                          {t}
                        </Badge>
                      ))}
                    </div>
                  </td>
                  <td className="p-2 text-sm">{when(u.lastActive, timezone)}</td>
                  <td className="hidden p-2 text-right tabular-nums lg:table-cell">
                    {u.courseCount}
                    {u.semesterCount > 1 && (
                      <span className="block text-xs text-muted-foreground">{u.semesterCount} semesters</span>
                    )}
                  </td>
                  <td className="hidden p-2 text-right tabular-nums lg:table-cell">{u.activeDays30}</td>
                </>
              }
              detail={
                <UserDetail
                  u={u}
                  timezone={timezone}
                  self={u.id === me.accountId}
                  tags={tags.get(u.studentId) ?? []}
                  segment={segments.get(u.studentId)!}
                  orgs={orgs.map((o) => ({ id: o.id, name: o.name }))}
                />
              }
            />
          ))}
        </Table>
      </div>
    </section>
  );
}

type AdminUser = ReturnType<typeof listUsers>[number];

/** One labelled block of the detail panel. */
function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 space-y-1">
      <h3 className="label-caps">{title}</h3>
      <div className="space-y-0.5 text-sm">{children}</div>
    </div>
  );
}

/** Everything about one account that doesn't fit the row: who they are, setup, activity and the admin actions. */
function UserDetail({
  u,
  timezone,
  self,
  tags,
  segment,
  orgs,
}: {
  u: AdminUser;
  timezone: string;
  self: boolean;
  tags: string[];
  segment: ReturnType<typeof getSegment>;
  orgs: { id: string; name: string }[];
}) {
  const email = getEmailView(db, u.studentId);
  const about = [
    u.profile.school,
    u.profile.classYear && CLASS_YEAR_LABELS[u.profile.classYear as keyof typeof CLASS_YEAR_LABELS],
  ]
    .filter(Boolean)
    .join(" · ");
  const study = [u.profile.major, u.profile.expectedGraduation && `grad ${u.profile.expectedGraduation}`]
    .filter(Boolean)
    .join(" · ");
  const lastUsed = Object.entries(u.lastUsed);
  return (
    <div className="space-y-4 pt-2">
      <div className="grid gap-x-8 gap-y-4 md:grid-cols-2">
        <Block title="About">
          {u.profile.status === "answered" ? (
            <>
              <p>{about || "—"}</p>
              {study && <p className="text-muted-foreground">{study}</p>}
            </>
          ) : (
            <p className="text-muted-foreground">{u.profile.status === "skipped" ? "Skipped" : "Not asked yet"}</p>
          )}
        </Block>
        <Block title="Found us">
          {u.inviteLabel && <p>Invite: {u.inviteLabel}</p>}
          {u.profile.heardFrom && (
            <p className="text-muted-foreground">
              {HEARD_FROM_LABELS[u.profile.heardFrom as keyof typeof HEARD_FROM_LABELS]}
              {u.profile.heardFromNote ? `: ${u.profile.heardFromNote}` : ""}
            </p>
          )}
          {!u.inviteLabel && !u.profile.heardFrom && <p className="text-muted-foreground">—</p>}
        </Block>
        <Block title={`Setup · ${u.setupDone} of 4`}>
          <ul className="flex flex-wrap gap-x-4 gap-y-0.5">
            {(Object.keys(STEP_LABELS) as (keyof typeof STEP_LABELS)[]).map((k) => (
              <li key={k} className={u.setup[k] ? "" : "text-muted-foreground"}>
                {u.setup[k] ? "✓" : "○"} {STEP_LABELS[k]}
              </li>
            ))}
          </ul>
          <p className="text-muted-foreground">
            {u.syllabiConfirmed} syllab{u.syllabiConfirmed === 1 ? "us" : "i"} ·{" "}
            {u.transcriptApplied ? "transcript added" : "no transcript"} · Canvas synced{" "}
            {when(u.lastCanvasSync, timezone)}
          </p>
          <p className="text-muted-foreground">Time zone: {u.timezone}</p>
        </Block>
        <Block title="Activity">
          <p>
            Signed up {when(u.createdAt, timezone)} · last active {when(u.lastActive, timezone)}
          </p>
          <p className="text-muted-foreground">
            {u.courseCount} course{u.courseCount === 1 ? "" : "s"}
            {u.semesterCount > 1 ? ` in ${u.semesterCount} semesters` : ""} · {u.activeDays30} day
            {u.activeDays30 === 1 ? "" : "s"} used in the last 30
          </p>
          {lastUsed.length > 0 && (
            <p className="text-muted-foreground">
              Last used:{" "}
              {lastUsed.map(([k, day]) => `${USAGE_LABELS[k as keyof typeof USAGE_LABELS]} ${day}`).join(", ")}
            </p>
          )}
        </Block>
      </div>
      <Block title="Email">
        <p>
          {STAGE_LABELS[segment.stage]} · engagement {segment.engagement}/100 ·{" "}
          {email.unsubscribedAt
            ? "unsubscribed"
            : email.pausedUntil
              ? `paused until ${when(email.pausedUntil, timezone)}`
              : `${email.cadence} cadence${email.cadenceSource === "default" ? "" : ` (set by ${email.cadenceSource === "user" ? "them" : email.cadenceSource})`}`}
        </p>
        {segment.signals.length > 0 && (
          <p className="text-muted-foreground">{segment.signals.map((s) => SIGNAL_LABELS[s]).join(" · ")}</p>
        )}
        {segment.betweenTerms && <p className="text-muted-foreground">No semester in progress</p>}
        {email.recent.length > 0 && (
          <p className="text-muted-foreground">
            Last email: {email.recent[0].subject} ({when(email.recent[0].at, timezone)})
          </p>
        )}
        <EmailControls accountId={u.id} tags={tags} cadence={email.cadence} paused={email.pausedUntil !== null} />
      </Block>
      <Block title="Organization">
        <MoveToInstitutionForm
          studentId={u.studentId}
          current={u.institutionId && u.institutionName ? { id: u.institutionId, name: u.institutionName } : null}
          schools={orgs}
        />
      </Block>
      <Block title="Manage">
        <UserActions
          user={{
            id: u.id,
            username: u.username,
            verified: u.verified,
            isAdmin: u.isAdmin,
            disabled: u.disabled,
            self,
          }}
        />
      </Block>
    </div>
  );
}
