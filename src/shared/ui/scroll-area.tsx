import * as React from "react";

interface ScrollAreaProps extends Omit<React.ComponentProps<"div">, "children"> {
  /** Accessible name for the list. */
  label: string;
  /** Classes for the element holding the content (grid, dividers, padding). `className` styles the outer box. */
  innerClassName?: string;
  children: React.ReactNode;
}

/**
 * A named block for a list or table. It used to scroll on its own inside a fixed-height page; pages
 * now scroll as a whole, so this just lets the list take the height it needs. The name is kept so
 * every list still has an accessible label, and so a list could be given its own scroll again with
 * `className="max-h-80 overflow-y-auto"` if one ever needs it.
 */
export function ScrollArea({ label, className, innerClassName, children, ...props }: ScrollAreaProps) {
  return (
    <div className={className} {...props}>
      <div role="group" aria-label={label} className={innerClassName}>
        {children}
      </div>
    </div>
  );
}
