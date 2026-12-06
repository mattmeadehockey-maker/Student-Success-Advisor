import Link from "next/link";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <header className="mb-4 flex shrink-0 flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-heading text-[22px] leading-tight font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions}
    </header>
  );
}

/**
 * Stands in for a page of the new site map until it is built: says so, and links to where its content lives today.
 */
export function ComingSoon({ what, links }: { what: string; links: readonly { href: string; label: string }[] }) {
  return (
    <div className="rounded-lg border border-dashed p-6 text-sm" data-slot="coming-soon">
      <p className="font-medium">{what}</p>
      {links.length > 0 && (
        <>
          <p className="mt-2 text-muted-foreground">Until then, it&apos;s here:</p>
          <ul className="mt-1 list-disc pl-5">
            {links.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="font-medium underline underline-offset-4">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
