import { ChevronRight } from "lucide-react";
import Link from "next/link";

/** "Dashboard › AQM 2000": earlier steps are blue links, the last is the page you're on. */
export function Breadcrumb({ trail }: { trail: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
      {trail.map((step, i) => {
        const last = i === trail.length - 1;
        return (
          <span key={step.label} className="flex items-center gap-1">
            {step.href && !last ? (
              <Link href={step.href} className="text-primary hover:underline">
                {step.label}
              </Link>
            ) : (
              <span aria-current={last ? "page" : undefined}>{step.label}</span>
            )}
            {!last && <ChevronRight className="size-3.5" aria-hidden />}
          </span>
        );
      })}
    </nav>
  );
}
