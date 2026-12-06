import { Suspense } from "react";
import { Loading } from "@/shared/app-shell/no-data";
import { requireAdmin } from "@/shared/auth/admin";
import { listUsers } from "@/shared/auth/admin-store";
import { getCurrentStudent } from "@/shared/data/courses";
import { db } from "@/shared/db/client";
import { ManageUser } from "@/features/admin/admin-forms";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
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

async function Users({ searchParams }: { searchParams: PageProps<"/admin">["searchParams"] }) {
  const me = await requireAdmin();
  const { timezone } = await getCurrentStudent();
  const q = (await searchParams).q;
  const search = typeof q === "string" ? q.slice(0, 100) : "";
  const users = listUsers(db, search);

  return (
    <section className="space-y-3" aria-label="Accounts">
      <form method="get" className="flex max-w-md gap-2" role="search">
        <label htmlFor="q" className="sr-only">
          Search by username or email
        </label>
        <Input id="q" name="q" defaultValue={search} placeholder="Search username or email" className="h-8" />
        <Button type="submit" size="sm" variant="outline">
          Search
        </Button>
      </form>
      <p className="text-xs text-muted-foreground">
        {users.length} account{users.length === 1 ? "" : "s"}
        {search ? ` matching “${search}”` : ""}. Sign-ups that never confirm their email are removed after 7 days.
      </p>
      <div className="overflow-x-auto rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Username</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Signed up</TableHead>
              <TableHead>Last active</TableHead>
              <TableHead className="text-right">Courses</TableHead>
              <TableHead>
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((u) => (
              <TableRow key={u.id} className="align-top">
                <TableCell className="font-medium">
                  {u.username}
                  {u.id === me.accountId && <span className="ml-1 text-xs text-muted-foreground">(you)</span>}
                </TableCell>
                <TableCell className="max-w-56 truncate" title={u.email}>
                  {u.email}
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
                <TableCell>{when(u.createdAt, timezone)}</TableCell>
                <TableCell>{when(u.lastActive, timezone)}</TableCell>
                <TableCell className="text-right tabular-nums">{u.courseCount}</TableCell>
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
