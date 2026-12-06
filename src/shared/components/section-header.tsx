/**
 * The heading of a section on a page (Course standing, Path to your GPA target, Backups…): its title, and an optional
 * line saying what it is for. `id` is the heading's id, for the section's aria-labelledby.
 */
export function SectionHeader({
  id,
  title,
  description,
  level = 2,
  className,
}: {
  id: string;
  title: string;
  description?: React.ReactNode;
  level?: 2 | 3;
  className?: string;
}) {
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <div className={className ?? "mb-3"}>
      <Heading id={id} className="ui-section-title">
        {title}
      </Heading>
      {description && <p className="ui-section-description">{description}</p>}
    </div>
  );
}
