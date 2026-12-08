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
    <header
      className={description || actions ? "mb-4 flex shrink-0 flex-wrap items-end justify-between gap-3" : "contents"}
    >
      {/* The page's name is already in the top bar, so the heading is for screen readers only. */}
      <h1 className="sr-only">{title}</h1>
      {description && <p className="text-sm text-muted-foreground">{description}</p>}
      {actions}
    </header>
  );
}
