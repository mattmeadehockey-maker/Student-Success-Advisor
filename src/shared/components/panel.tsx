import { cn } from "@/shared/lib/utils";

/** The white rounded box every page section sits in. One place for its corners, border, shadow and padding. */
export const panelClass = "rounded-[var(--radius-panel)] border bg-card p-6 shadow-[var(--shadow-box)]";

export function Panel({
  as: Tag = "section",
  className,
  children,
  ...rest
}: {
  as?: "section" | "div" | "article";
  className?: string;
  children: React.ReactNode;
} & React.HTMLAttributes<HTMLElement>) {
  return (
    <Tag className={cn(panelClass, className)} {...rest}>
      {children}
    </Tag>
  );
}
