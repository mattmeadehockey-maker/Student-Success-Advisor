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
    <header className="mb-4 short:mb-2 flex shrink-0 flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-heading text-[22px] leading-tight font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-0.5 text-sm text-muted-foreground short:hidden">{description}</p>}
      </div>
      {actions}
    </header>
  );
}

export function ComingSoon({ section, children }: { section: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed p-8 text-sm text-muted-foreground">
      <p className="font-medium text-foreground">Built in {section}.</p>
      <p className="mt-1">{children}</p>
    </div>
  );
}
