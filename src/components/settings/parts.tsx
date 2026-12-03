import { ArrowLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/app-shell/page-header";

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
