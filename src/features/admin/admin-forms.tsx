"use client";

import { useActionState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import type { AdminResult } from "@/shared/auth/admin-actions";
import {
  adminAddCost,
  adminAddTag,
  adminPauseEmail,
  adminRemoveTag,
  adminSetEmailCadence,
  adminAddLibraryDoc,
  adminBackupNow,
  adminCreateInvite,
  adminDeleteAccount,
  adminDeleteLibraryDoc,
  adminPromoteFile,
  adminRefreshLibraryDoc,
  adminMarkVerified,
  adminOneTimePassword,
  adminResendVerification,
  adminRemoveCost,
  adminRestartSite,
  adminRevokeInvite,
  adminSaveConnection,
  adminSetFeedbackDone,
  adminSendReset,
  adminSendTestEmail,
  adminSetAdmin,
  adminSetDisabled,
  adminSetMonitorLink,
  adminSetSupportText,
  adminSetAiPrices,
  adminSetSignupMode,
  adminStopSiteGeminiKey,
  adminTestSiteGeminiKey,
  adminUseMyGeminiKeyForSite,
  adminSetBookingLink,
} from "@/shared/auth/admin-actions";
import { nativeSelectClass } from "@/shared/ui/native-select";
import type { SignupPolicy } from "@/shared/auth/signup-policy";

type Action = (prev: AdminResult, fd: FormData) => Promise<AdminResult>;

function Result({ state }: { state: AdminResult }) {
  if (!state) return null;
  return (
    <div role={state.ok ? "status" : "alert"} className="space-y-1 text-xs">
      <p className={state.ok ? "text-foreground" : "text-destructive"}>{state.message}</p>
      {state.secret && (
        <code className="block rounded bg-muted px-2 py-1 font-mono text-sm break-all select-all">{state.secret}</code>
      )}
    </div>
  );
}

/** One button that runs one admin action on one account. */
function ActionButton({
  action,
  accountId,
  label,
  fields = {},
  variant = "outline",
  securityTick = false,
}: {
  securityTick?: boolean;
  action: Action;
  accountId: string;
  label: string;
  fields?: Record<string, string>;
  variant?: "outline" | "destructive";
}) {
  const [state, run, pending] = useActionState<AdminResult, FormData>(action, null);
  return (
    <form action={run} className="max-w-full space-y-1">
      <input type="hidden" name="accountId" value={accountId} />
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {securityTick && <SecurityTick />}
      <Button type="submit" size="sm" variant={variant} disabled={pending}>
        {pending ? "Working…" : label}
      </Button>
      <Result state={state} />
    </form>
  );
}

/** For a student covered by an institution, the institution is emailed unless this is ticked. */
function SecurityTick() {
  return (
    <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <input type="checkbox" name="security" value="yes" /> Stops abuse or a security problem (don&apos;t tell their
      institution)
    </label>
  );
}

function DeleteAccount({ accountId, username }: { accountId: string; username: string }) {
  const [state, run, pending] = useActionState<AdminResult, FormData>(adminDeleteAccount, null);
  return (
    <form action={run} className="max-w-xl space-y-2 rounded-md border border-destructive/40 p-3">
      <input type="hidden" name="accountId" value={accountId} />
      <label htmlFor={`confirm-${accountId}`} className="block text-xs">
        Delete the account and all of its data. This can&apos;t be undone (except from a backup). Type <b>{username}</b>{" "}
        to confirm.
      </label>
      <SecurityTick />
      <div className="flex flex-wrap gap-2">
        <Input
          id={`confirm-${accountId}`}
          name="confirmUsername"
          autoComplete="off"
          className="h-8 w-48"
          spellCheck={false}
        />
        <Button type="submit" size="sm" variant="destructive" disabled={pending}>
          {pending ? "Deleting…" : "Delete account"}
        </Button>
      </div>
      <Result state={state} />
    </form>
  );
}

export interface ManagedUser {
  id: string;
  username: string;
  verified: boolean;
  isOwner: boolean;
  disabled: boolean;
  self: boolean;
}

/** The actions for one account, shown in its row's detail panel: buttons in a wrapping row, deleting on its own line. */
export function UserActions({ user }: { user: ManagedUser }) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start gap-2">
        {!user.verified && (
          <>
            <ActionButton action={adminResendVerification} accountId={user.id} label="Resend confirmation email" />
            <ActionButton action={adminMarkVerified} accountId={user.id} label="Mark email confirmed" />
          </>
        )}
        <ActionButton action={adminSendReset} accountId={user.id} label="Email a password reset link" />
        {!user.self && (
          <>
            <ActionButton action={adminOneTimePassword} accountId={user.id} label="Make a one-time password" />
            <ActionButton
              action={adminSetAdmin}
              accountId={user.id}
              label={user.isOwner ? "Remove admin" : "Make admin"}
              fields={{ admin: user.isOwner ? "no" : "yes" }}
            />
            <ActionButton
              action={adminSetDisabled}
              securityTick
              accountId={user.id}
              label={user.disabled ? "Turn account back on" : "Turn account off"}
              fields={{ disable: user.disabled ? "no" : "yes" }}
              variant={user.disabled ? "outline" : "destructive"}
            />
          </>
        )}
      </div>
      {user.self ? (
        <p className="text-xs text-muted-foreground">
          This is you. Use Settings → You for your password and Settings → Privacy to delete your account.
        </p>
      ) : (
        <DeleteAccount accountId={user.id} username={user.username} />
      )}
    </div>
  );
}

const MODES: { value: SignupPolicy; label: string; hint: string }[] = [
  {
    value: "open",
    label: "Open",
    hint: "Anyone with the link can sign up as an individual (they confirm their email first). Individuals are frozen: use Invite only.",
  },
  {
    value: "invite",
    label: "Invite only",
    hint: "New accounts need a one-time invite code. Institution codes and school sign-in always work. This is the setting while individuals are frozen.",
  },
  { value: "closed", label: "Closed", hint: "Nobody new can sign up with a code. School sign-in still works." },
];

export function SignupModeForm({ mode }: { mode: SignupPolicy }) {
  const [state, run, pending] = useActionState<AdminResult, FormData>(adminSetSignupMode, null);
  return (
    <form action={run} className="space-y-3">
      <fieldset className="space-y-2">
        <legend className="sr-only">Who can sign up</legend>
        {MODES.map((m) => (
          <label key={m.value} className="flex items-start gap-2 text-sm">
            <input type="radio" name="mode" value={m.value} defaultChecked={m.value === mode} className="mt-1" />
            <span>
              <span className="font-medium">{m.label}</span>
              <span className="block text-xs text-muted-foreground">{m.hint}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "Saving…" : "Save"}
      </Button>
      <Result state={state} />
    </form>
  );
}

export function MonitorLinkForm({ saved }: { saved: string | null }) {
  const [state, run, pending] = useActionState<AdminResult, FormData>(adminSetMonitorLink, null);
  return (
    <form action={run} className="space-y-2">
      <label className="block text-xs text-muted-foreground" htmlFor="monitor-url">
        Link to your monitor&apos;s page (optional)
      </label>
      <div className="flex flex-wrap gap-2">
        <Input
          id="monitor-url"
          name="url"
          type="url"
          inputMode="url"
          placeholder="https://"
          defaultValue={saved ?? ""}
          className="min-w-0 flex-1"
        />
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
      </div>
      <Result state={state} />
    </form>
  );
}

/** One school's advising booking page (the Advisor's "talk to your advisor" card opens it). Empty removes it. */
export function BookingLinkForm({
  school,
  url,
  label,
}: {
  school?: string;
  url?: string | null;
  label?: string | null;
}) {
  const [state, run, pending] = useActionState<AdminResult, FormData>(adminSetBookingLink, null);
  return (
    <form action={run} className="space-y-2">
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-xs text-muted-foreground">
          School
          <Input
            name="school"
            defaultValue={school ?? ""}
            readOnly={!!school}
            placeholder="Babson College"
            className="w-44"
          />
        </label>
        <label className="grid min-w-56 flex-1 gap-1 text-xs text-muted-foreground">
          Booking page
          <Input name="url" type="url" inputMode="url" placeholder="https://" defaultValue={url ?? ""} />
        </label>
        <label className="grid gap-1 text-xs text-muted-foreground">
          Called
          <Input name="label" defaultValue={label ?? ""} placeholder="Advisor Link" className="w-36" />
        </label>
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
      </div>
      <Result state={state} />
    </form>
  );
}

export function AiPricesForm({ chat, doc }: { chat: number; doc: number }) {
  const [state, run, pending] = useActionState<AdminResult, FormData>(adminSetAiPrices, null);
  return (
    <form action={run} className="flex flex-wrap items-end gap-3">
      <label className="space-y-1 text-xs text-muted-foreground">
        Per chat message ($)
        <Input name="chat" defaultValue={String(chat)} inputMode="decimal" className="h-8 w-28" />
      </label>
      <label className="space-y-1 text-xs text-muted-foreground">
        Per syllabus or transcript reading ($)
        <Input name="doc" defaultValue={String(doc)} inputMode="decimal" className="h-8 w-28" />
      </label>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "Saving…" : "Save prices"}
      </Button>
      <Result state={state} />
    </form>
  );
}

export function SupportTextForm({ saved }: { saved: string }) {
  const [state, run, pending] = useActionState<AdminResult, FormData>(adminSetSupportText, null);
  return (
    <form action={run} className="space-y-2">
      <label className="block text-xs text-muted-foreground" htmlFor="support-text">
        What the Advisor shares (plain text; leave empty for the default)
      </label>
      <textarea
        id="support-text"
        name="text"
        rows={5}
        maxLength={600}
        defaultValue={saved}
        className="w-full rounded-md border bg-background px-3 py-2 text-sm"
      />
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "Saving…" : "Save"}
      </Button>
      <Result state={state} />
    </form>
  );
}

function OneButton({ action, label, busy }: { action: () => Promise<AdminResult>; label: string; busy: string }) {
  const [state, run, pending] = useActionState<AdminResult, FormData>(() => action(), null);
  return (
    <form action={run} className="space-y-2">
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        {pending ? busy : label}
      </Button>
      <Result state={state} />
    </form>
  );
}

export const BackupNowButton = () => <OneButton action={adminBackupNow} label="Back up now" busy="Backing up…" />;
export const TestEmailButton = () => (
  <OneButton action={adminSendTestEmail} label="Send me a test email" busy="Sending…" />
);

export function CreateInviteForm() {
  const [state, run, pending] = useActionState<AdminResult, FormData>(adminCreateInvite, null);
  return (
    <form action={run} className="space-y-2">
      <div className="flex flex-wrap items-end gap-2">
        <label className="space-y-1 text-xs">
          <span className="block">Who it&apos;s for</span>
          <Input name="label" required maxLength={60} className="h-8 w-48" />
        </label>
        <label className="space-y-1 text-xs">
          <span className="block">Good for</span>
          <select name="days" defaultValue="7" className={`${nativeSelectClass} h-8`}>
            {[1, 3, 7, 14, 30, 90].map((d) => (
              <option key={d} value={d}>
                {d} day{d === 1 ? "" : "s"}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Making…" : "Make invite"}
        </Button>
      </div>
      <Result state={state} />
    </form>
  );
}

export function RevokeInviteButton({ inviteId }: { inviteId: string }) {
  const [state, run, pending] = useActionState<AdminResult, FormData>(adminRevokeInvite, null);
  return (
    <form action={run}>
      <input type="hidden" name="inviteId" value={inviteId} />
      <Button type="submit" size="sm" variant="ghost" disabled={pending}>
        Revoke
      </Button>
      <Result state={state} />
    </form>
  );
}

const LIBRARY_KIND_LABELS = [
  ["handbook", "Handbook"],
  ["policy", "Policy"],
  ["catalog", "Course catalog or requirements"],
  ["guide", "Study guide"],
  ["calendar", "Academic calendar (dates are read for the Advisor)"],
] as const;

export function AddLibraryDocForm({ schools }: { schools: string[] }) {
  const [state, run, pending] = useActionState<AdminResult, FormData>(adminAddLibraryDoc, null);
  return (
    <form action={run} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1 text-sm sm:col-span-1">
          <span className="text-xs text-muted-foreground">Title</span>
          <Input name="title" required maxLength={120} placeholder="Honors policy 2026" />
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-xs text-muted-foreground">Kind</span>
          <select name="kind" className={nativeSelectClass} defaultValue="policy">
            {LIBRARY_KIND_LABELS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-xs text-muted-foreground">School (blank = every school)</span>
          <Input name="school" list="library-schools" maxLength={80} placeholder="Babson College" />
          <datalist id="library-schools">
            {schools.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </label>
      </div>
      <label className="block space-y-1 text-sm">
        <span className="text-xs text-muted-foreground">Web address (the page is opened and its text is read)</span>
        <Input name="webAddress" type="url" maxLength={300} placeholder="https://" />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="followLinks" className="size-4" />
        <span>Also read the pages it links to on the same site (up to 40). Use this for a list or index page.</span>
      </label>
      <label className="block space-y-1 text-sm">
        <span className="text-xs text-muted-foreground">Or a PDF (up to 10 MB), or paste the text below</span>
        <Input type="file" name="file" accept="application/pdf" />
      </label>
      <label className="block space-y-1 text-sm">
        <span className="text-xs text-muted-foreground">Pasted text</span>
        <textarea
          name="text"
          rows={6}
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
          placeholder="Paste the page or policy text here"
        />
      </label>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "Adding…" : "Add to library"}
      </Button>
      <Result state={state} />
    </form>
  );
}

/** One student document offered to the library: the admin may rename it, then add it for that student's school. */
export function PromoteFileButton({ fileId, title }: { fileId: string; title: string }) {
  const [state, run, pending] = useActionState<AdminResult, FormData>(adminPromoteFile, null);
  return (
    <form action={run} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="fileId" value={fileId} />
      <input
        name="title"
        defaultValue={title}
        aria-label="Library title"
        className="h-8 w-64 rounded-md border bg-background px-2 text-sm"
      />
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "Adding…" : "Add to library"}
      </Button>
      <Result state={state} />
    </form>
  );
}

export function DeleteLibraryDocButton({ docId, title }: { docId: string; title: string }) {
  const [state, run, pending] = useActionState<AdminResult, FormData>(adminDeleteLibraryDoc, null);
  return (
    <form action={run} className="space-y-1">
      <input type="hidden" name="docId" value={docId} />
      <input type="hidden" name="title" value={title} />
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        {pending ? "Removing…" : "Remove"}
      </Button>
      <Result state={state} />
    </form>
  );
}

/** Reads a web document's pages again now (they are also read again monthly), or a calendar's dates. */
export function RefreshLibraryDocButton({ docId }: { docId: string }) {
  const [state, run, pending] = useActionState<AdminResult, FormData>(adminRefreshLibraryDoc, null);
  return (
    <form action={run} className="space-y-1">
      <input type="hidden" name="docId" value={docId} />
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        {pending ? "Reading…" : "Refresh"}
      </Button>
      <Result state={state} />
    </form>
  );
}

export function ConnectionForm({
  provider,
  saved,
  app,
  tokenHelp,
}: {
  provider: "fly" | "resend";
  saved: boolean;
  app?: string;
  tokenHelp: string;
}) {
  const [state, run, pending] = useActionState<AdminResult, FormData>(adminSaveConnection, null);
  return (
    <form action={run} className="space-y-2">
      <input type="hidden" name="provider" value={provider} />
      {provider === "fly" && (
        <label className="block space-y-1 text-sm">
          <span className="text-xs text-muted-foreground">Fly app name</span>
          <Input name="app" defaultValue={app} maxLength={60} />
        </label>
      )}
      <label className="block space-y-1 text-sm">
        <span className="text-xs text-muted-foreground">
          {saved ? "Replace the saved key (it can't be shown again)" : "Key"}: {tokenHelp}
        </span>
        <Input
          name="token"
          type="password"
          autoComplete="off"
          placeholder={saved ? "Saved ••••••••" : "Paste the key"}
        />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
        {saved && (
          <Button type="submit" name="remove" value="1" size="sm" variant="outline" disabled={pending}>
            Remove saved key
          </Button>
        )}
      </div>
      <Result state={state} />
    </form>
  );
}

export function RestartSiteButton() {
  const [state, run, pending] = useActionState<AdminResult, FormData>(() => adminRestartSite(), null);
  return (
    <form
      action={run}
      onSubmit={(e) => {
        if (!window.confirm("Restart the site now? Everyone is disconnected for about half a minute."))
          e.preventDefault();
      }}
      className="space-y-2"
    >
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        {pending ? "Restarting…" : "Restart the site"}
      </Button>
      <Result state={state} />
    </form>
  );
}

export function DoneButton({ id, done }: { id: string; done: boolean }) {
  const [, run, pending] = useActionState<AdminResult, FormData>(adminSetFeedbackDone, null);
  return (
    <form action={run}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="done" value={done ? "0" : "1"} />
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        {done ? "Reopen" : "Mark done"}
      </Button>
    </form>
  );
}

export function AddCostForm({ labels, month }: { labels: readonly string[]; month: string }) {
  const [state, run, pending] = useActionState<AdminResult, FormData>(adminAddCost, null);
  return (
    <form action={run} className="space-y-2">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1 text-sm">
          <span className="text-xs text-muted-foreground">Month</span>
          <Input name="month" type="month" defaultValue={month} required />
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-xs text-muted-foreground">What for</span>
          <Input name="label" list="cost-labels" defaultValue={labels[0]} maxLength={60} required />
          <datalist id="cost-labels">
            {labels.map((l) => (
              <option key={l} value={l} />
            ))}
          </datalist>
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-xs text-muted-foreground">Amount in dollars</span>
          <Input name="amount" inputMode="decimal" placeholder="5.00" required />
        </label>
      </div>
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "Adding…" : "Add bill"}
      </Button>
      <Result state={state} />
    </form>
  );
}

export function RemoveCostButton({ id }: { id: string }) {
  const [, run, pending] = useActionState<AdminResult, FormData>(adminRemoveCost, null);
  return (
    <form action={run}>
      <input type="hidden" name="id" value={id} />
      <Button type="submit" size="sm" variant="ghost" disabled={pending}>
        Remove
      </Button>
    </form>
  );
}

/** One button for one no-input admin action, with its result under it. */
function OneShot({
  action,
  label,
  busy,
  variant = "outline",
}: {
  action: () => Promise<AdminResult>;
  label: string;
  busy: string;
  variant?: "default" | "outline";
}) {
  const [state, run, pending] = useActionState<AdminResult, FormData>(() => action(), null);
  return (
    <form action={run} className="space-y-1.5">
      <Button type="submit" size="sm" variant={variant} disabled={pending}>
        {pending ? busy : label}
      </Button>
      <Result state={state} />
    </form>
  );
}

/** Owner → Platform: choose the key the site's own AI runs on, check it, or stop using it. */
export function SiteGeminiKeyButtons({ usingMine, hasKey }: { usingMine: boolean; hasKey: boolean }) {
  return (
    <div className="flex flex-wrap items-start gap-2">
      {!usingMine && (
        <OneShot
          action={adminUseMyGeminiKeyForSite}
          label="Use my Gemini key for the whole site"
          busy="Checking your key…"
          variant="default"
        />
      )}
      {hasKey && <OneShot action={adminTestSiteGeminiKey} label="Test" busy="Asking Google…" />}
      {usingMine && <OneShot action={adminStopSiteGeminiKey} label="Stop using my key" busy="Working…" />}
    </div>
  );
}

const CADENCE_OPTIONS = ["normal", "light", "minimal", "off"] as const;
const SUGGESTED_TAGS = ["test", "beta", "vip", "do_not_email", "friends_family"];

/** One student's email controls in the Admin list: tags, cadence and pause. */
export function EmailControls({
  accountId,
  tags,
  cadence,
  paused,
}: {
  accountId: string;
  tags: string[];
  cadence: string;
  paused: boolean;
}) {
  const [tagState, addTag, tagPending] = useActionState<AdminResult, FormData>(adminAddTag, null);
  const [cadState, setCad, cadPending] = useActionState<AdminResult, FormData>(adminSetEmailCadence, null);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {tags.length === 0 && <span className="text-xs text-muted-foreground">No tags</span>}
        {tags.map((t) => (
          <TagChip key={t} accountId={accountId} tag={t} />
        ))}
      </div>
      <form action={addTag} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="accountId" value={accountId} />
        <Input
          name="tag"
          list={`tags-${accountId}`}
          placeholder="Add a tag"
          autoComplete="off"
          className="h-8 w-40"
          aria-label="Tag to add"
        />
        <datalist id={`tags-${accountId}`}>
          {SUGGESTED_TAGS.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
        <Button type="submit" size="sm" variant="outline" disabled={tagPending}>
          Add tag
        </Button>
        <Result state={tagState} />
      </form>
      <form action={setCad} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="accountId" value={accountId} />
        <select name="cadence" defaultValue={cadence} className={`${nativeSelectClass} h-8`} aria-label="Email cadence">
          {CADENCE_OPTIONS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <Button type="submit" size="sm" variant="outline" disabled={cadPending}>
          Set cadence
        </Button>
        <Result state={cadState} />
      </form>
      <div className="flex flex-wrap gap-2">
        {paused ? (
          <ActionButton action={adminPauseEmail} accountId={accountId} label="Resume email" fields={{ days: "0" }} />
        ) : (
          <ActionButton
            action={adminPauseEmail}
            accountId={accountId}
            label="Pause email 30 days"
            fields={{ days: "30" }}
          />
        )}
      </div>
    </div>
  );
}

function TagChip({ accountId, tag }: { accountId: string; tag: string }) {
  const [, run, pending] = useActionState<AdminResult, FormData>(adminRemoveTag, null);
  return (
    <form action={run} className="inline-flex">
      <input type="hidden" name="accountId" value={accountId} />
      <input type="hidden" name="tag" value={tag} />
      <button
        type="submit"
        disabled={pending}
        title={`Remove the ${tag} tag`}
        className="inline-flex items-center gap-1 rounded-full border bg-muted px-2 py-0.5 text-xs hover:bg-muted/60"
      >
        {tag}
        <span aria-hidden>×</span>
        <span className="sr-only">Remove {tag}</span>
      </button>
    </form>
  );
}
