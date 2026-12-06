/** A flat bordered box with a title and one line, for a part of Plan that has nothing to show yet. */
export function EmptyBox({ id, title, children }: { id?: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="ui-box">
      <h3 className="ui-panel-title">{title}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{children}</p>
    </section>
  );
}
