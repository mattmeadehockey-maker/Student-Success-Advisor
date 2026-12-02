export function PageHeader({ title, description }: { title: string; description?: string }) {
  return (
    <header className="mb-6">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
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
