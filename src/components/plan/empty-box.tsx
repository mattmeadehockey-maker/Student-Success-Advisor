/** A flat bordered box with a title and one line, for a part of Plan that has nothing to show yet. */
export function EmptyBox({ id, title, children }: { id?: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-16 rounded-md border bg-card p-4">
      <h3 className="text-sm font-bold">{title}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{children}</p>
    </section>
  );
}
