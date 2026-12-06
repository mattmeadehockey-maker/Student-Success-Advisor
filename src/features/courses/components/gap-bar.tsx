import { formatPercent } from "@/shared/lib/format";

/**
 * The gap at a glance: your grade (filled), the average you need on what's
 * left (tick), and the target band (shaded, from the target up).
 *
 * The scale zooms to where the numbers are, so a small gap still looks small
 * and a big one looks big. Numbers are repeated underneath so color and
 * position are never the only signal.
 */
export function GapBar({
  current,
  needed,
  target,
  targetLabel,
}: {
  current: number | null;
  /** Uniform percent needed on the remaining work; null when locked in or out of reach. */
  needed: number | null;
  target: number;
  /** What to call the target ('A', 'Pass'); defaults to its percent. */
  targetLabel?: string;
}) {
  if (current === null) return null;

  const marks = [current, target, ...(needed !== null ? [Math.min(needed, 100)] : [])];
  const lo = Math.max(0, Math.floor((Math.min(...marks) - 4) / 5) * 5);
  const pos = (x: number) => `${Math.min(100, Math.max(0, ((x - lo) / (100 - lo)) * 100))}%`;
  const beyond = needed !== null && needed > 100;

  return (
    <div>
      <div
        className="relative h-2 rounded-sm bg-muted"
        role="img"
        aria-label={`You are at ${formatPercent(current)}; target ${targetLabel ?? `${target}%`}${
          needed !== null ? `; you need ${Math.ceil(needed - 1e-9)}% on what's left` : ""
        }`}
      >
        <div className="absolute inset-y-0 rounded-r-sm bg-primary/15" style={{ left: pos(target), right: 0 }} />
        <div className="absolute inset-y-0 left-0 rounded-sm bg-foreground/70" style={{ width: pos(current) }} />
        {needed !== null && (
          <div
            className="absolute -inset-y-0.5 w-0.5 bg-amber-600"
            style={{
              left: pos(Math.min(needed, 100)),
              transform: "translateX(-1px)",
            }}
          />
        )}
      </div>
      <div className="mt-1 flex justify-between gap-2 text-xs text-muted-foreground tabular-nums">
        <span>
          You <span className="text-foreground">{formatPercent(current)}</span>
        </span>
        {needed !== null && (
          <span>
            Need <span className="text-foreground">{beyond ? ">100%" : `${Math.ceil(needed - 1e-9)}%`}</span>
          </span>
        )}
        <span>Target {targetLabel ?? `${target}%`}</span>
      </div>
    </div>
  );
}
