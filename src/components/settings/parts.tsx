import { ArrowLeft, CheckCircle2, ChevronRight, CircleDashed, XCircle } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/app-shell/page-header";
import type { IntegrationState } from "@/lib/env";

/** One screen of Settings: a way back to the list, a title, and the form(s). */
export function SettingsScreen({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <Link
        href="/settings"
        className="mb-2 inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> Settings
      </Link>
      <PageHeader title={title} description={description} />
      <div className="max-w-3xl space-y-4">{children}</div>
    </>
  );
}

/** A row in the Settings list: what it is, what it's set to now, and an arrow to open it. */
export function SettingsRow({
  href,
  title,
  description,
  value,
  lead,
}: {
  href: string;
  title: string;
  description?: string;
  value?: string;
  lead?: React.ReactNode;
}) {
  return (
    <li>
      <Link
        href={href}
        className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
      >
        {lead}
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{title}</span>
          {description && <span className="block truncate text-sm text-muted-foreground">{description}</span>}
        </span>
        {value && <span className="shrink-0 text-sm text-muted-foreground">{value}</span>}
        <ChevronRight
          className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
          aria-hidden
        />
      </Link>
    </li>
  );
}

export function StatusRow({
  label,
  state,
  detail,
}: {
  label: string;
  state: IntegrationState;
  detail?: string | null;
}) {
  const icon =
    state === "ok" ? (
      <CheckCircle2 className="size-4 text-emerald-600" aria-hidden />
    ) : state === "invalid" ? (
      <XCircle className="size-4 text-destructive" aria-hidden />
    ) : (
      <CircleDashed className="size-4 text-muted-foreground" aria-hidden />
    );
  const text = state === "ok" ? (detail ?? "Configured") : state === "invalid" ? "Set, but not a valid URL" : "Not set";
  return (
    <div className="flex items-center justify-between gap-4 py-1.5 text-sm">
      <span>{label}</span>
      <span className="flex items-center gap-1.5 text-muted-foreground">
        {icon}
        {text}
      </span>
    </div>
  );
}
