import { STATS_SECTIONS } from "./sections";

/**
 * Jump links to each section. A left menu on wide screens (it stays put while the page scrolls, like
 * the course page's menu) and a row you can swipe sideways on a phone.
 */
export function SectionMenu() {
  return (
    <nav aria-label="Statistics sections" className="shrink-0 md:sticky md:top-0 md:w-48 md:self-start">
      <ul className="flex gap-1 overflow-x-auto max-md:border-b max-md:pb-2 md:flex-col md:border-r md:pr-3">
        {STATS_SECTIONS.map((s) => (
          <li key={s.id} className="shrink-0">
            <a
              href={`#${s.id}`}
              className="flex items-baseline gap-2 rounded-sm px-2 py-1.5 text-sm whitespace-nowrap text-primary hover:bg-accent"
            >
              <span className="w-3 text-xs text-muted-foreground tabular-nums">{s.number}</span>
              {s.title}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
