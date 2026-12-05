"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export interface EmptyInsightItem {
  id: string;
  title: string;
  /** What it is waiting for, in one sentence. */
  message: string;
  link?: { href: string; label: string };
}

interface Registry {
  add: (item: EmptyInsightItem) => void;
  remove: (id: string) => void;
}

const EmptyContext = createContext<Registry | null>(null);

/**
 * Wraps a tab's grid of boxes. A box with too little data does not take a line of its own: it reports itself here, and
 * one closed line at the bottom of the grid says how many insights are waiting. Open it to see what each one needs.
 */
export function EmptyInsightsProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<EmptyInsightItem[]>([]);
  const registry = useMemo<Registry>(
    () => ({
      add: (item) => setItems((prev) => (prev.some((p) => p.id === item.id) ? prev : [...prev, item])),
      remove: (id) => setItems((prev) => prev.filter((p) => p.id !== id)),
    }),
    [],
  );
  return (
    <EmptyContext.Provider value={registry}>
      {children}
      {items.length > 0 && (
        <details className="group order-last col-span-full rounded-md border border-dashed text-xs text-muted-foreground">
          <summary className="cursor-pointer list-none px-3 py-2 marker:hidden">
            <span className="font-bold text-foreground">
              {items.length} more insight{items.length === 1 ? "" : "s"} will appear as you add data
            </span>{" "}
            <span className="underline underline-offset-4 group-open:hidden">See what each needs</span>
            <span className="hidden underline underline-offset-4 group-open:inline">Hide</span>
          </summary>
          <ul className="divide-y border-t">
            {items.map((item) => (
              <li key={item.id} id={item.id} className="px-3 py-1.5">
                <span className="font-bold text-foreground">{item.title}.</span> {item.message}{" "}
                {item.link && (
                  <Link href={item.link.href} className="text-primary hover:underline">
                    {item.link.label} →
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </EmptyContext.Provider>
  );
}

/**
 * One box that has too little data. Inside a tab's grid it joins the "more insights" line; anywhere else it falls back
 * to a single dashed line of its own.
 */
export function EmptyInsight({ id, title, message, link }: EmptyInsightItem) {
  const registry = useContext(EmptyContext);
  const linkHref = link?.href;
  const linkLabel = link?.label;
  useEffect(() => {
    if (!registry) return;
    registry.add({
      id,
      title,
      message,
      link: linkHref && linkLabel ? { href: linkHref, label: linkLabel } : undefined,
    });
    return () => registry.remove(id);
  }, [registry, id, title, message, linkHref, linkLabel]);
  if (registry) return null;
  return (
    <div
      id={id}
      className="order-last col-span-full flex min-w-0 scroll-mt-16 flex-wrap items-baseline gap-x-2 gap-y-0.5 rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground"
    >
      <span className="font-bold text-foreground">{title}</span>
      <span>{message}</span>
      {link && (
        <Link href={link.href} className="text-primary hover:underline">
          {link.label} →
        </Link>
      )}
    </div>
  );
}
