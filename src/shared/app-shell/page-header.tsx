import { InfoTip } from "@/shared/components/info-button";

export function PageHeader({
  title,
  description,
  tip,
  actions,
}: {
  title: string;
  /** A line that always shows under the top bar; use it only where a new user needs it. */
  description?: string;
  /** A note that shows on hover over a small "i" instead of taking a line. */
  tip?: string;
  actions?: React.ReactNode;
}) {
  return (
    <header
      className={
        description || actions || tip ? "mb-4 flex shrink-0 flex-wrap items-end justify-between gap-3" : "contents"
      }
    >
      {/* The page's name is already in the top bar, so the heading is for screen readers only. */}
      <h1 className="sr-only">{title}</h1>
      {description && <p className="text-sm text-muted-foreground">{description}</p>}
      {tip && !description && (
        <InfoTip label={`About ${title}`} side="bottom">
          {tip}
        </InfoTip>
      )}
      {actions}
    </header>
  );
}
