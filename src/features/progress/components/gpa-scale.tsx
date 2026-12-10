import type { GpaLine } from "@/shared/gpa";

export interface ScaleFigures {
  lo: number;
  hi: number;
  ticks: number[];
  now: number | null;
  likely: number | null;
  low: number | null;
  high: number | null;
  goal: number | null;
}

const two = (n: number) => n.toFixed(2);

/**
 * One scale for the cumulative GPA: the low-to-high band, Now, Likely and "if you hit your goals" as ticks, and every
 * cumulative GPA line inside the range as a dashed mark. Labels sit on alternate sides so close figures don't collide.
 */
export function GpaScale({ f, lines }: { f: ScaleFigures; lines: readonly GpaLine[] }) {
  const pct = (v: number) => Math.max(0, Math.min(100, ((v - f.lo) / (f.hi - f.lo)) * 100));
  const at = (v: number) => `${pct(v)}%`;
  const inRange = (v: number) => v >= f.lo - 1e-9 && v <= f.hi + 1e-9;
  // Lines take turns between two label rows, so their names never sit on top of each other.
  const shown = lines
    .filter((l) => l.scope !== "semester" && inRange(l.minGpa))
    .sort((a, b) => a.minGpa - b.minGpa)
    .map((l, i) => ({ ...l, row: i % 2 }));

  return (
    <div className="mt-6">
      <div className="relative mx-1 h-[6.25rem] max-md:h-[3.75rem]">
        <div
          className="absolute inset-x-0 top-0 h-[6.25rem] max-md:-translate-y-[2.5rem]"
          role="img"
          aria-label={[
            f.now !== null && `today ${two(f.now)}`,
            f.likely !== null && `expected ${two(f.likely)}`,
            f.low !== null && f.high !== null && `range ${two(f.low)} to ${two(f.high)}`,
            f.goal !== null && `if you hit your goals ${two(f.goal)}`,
          ]
            .filter(Boolean)
            .join(", ")}
        >
          {shown.map((l) => (
            <div
              key={l.label}
              className="absolute bottom-7 border-l-[1.5px] border-dashed border-rule-strong"
              style={{ left: at(l.minGpa), top: l.row === 0 ? "1.1rem" : "2.1rem" }}
            >
              <span
                className={`absolute -top-[1.1rem] text-xs whitespace-nowrap text-muted-foreground max-md:hidden ${pct(l.minGpa) > 55 ? "right-1" : "left-1"}`}
              >
                {l.label} {two(l.minGpa)}
              </span>
            </div>
          ))}
          <div className="absolute inset-x-0 top-[3.25rem] h-1.5 rounded-full bg-muted" />
          {f.low !== null && f.high !== null && (
            <div
              className="absolute top-[3.25rem] h-1.5 rounded-full bg-primary/35"
              style={{ left: at(f.low), width: `calc(${at(f.high)} - ${at(f.low)})` }}
            />
          )}
          {f.goal !== null && (
            <span
              className="absolute top-[2.85rem] h-5 w-0.5 -translate-x-1/2 rounded bg-primary/45"
              style={{ left: at(f.goal) }}
            />
          )}
          {f.now !== null && (
            <span
              className="absolute top-[2.75rem] h-[1.4rem] w-[3px] -translate-x-1/2 rounded bg-foreground/70"
              style={{ left: at(f.now) }}
            />
          )}
          {f.likely !== null && (
            <span
              className="absolute top-[2.5rem] h-[2.1rem] w-1 -translate-x-1/2 rounded bg-primary"
              style={{ left: at(f.likely) }}
            />
          )}

          {/* Likely and Now each get a row; a label runs away from the nearer edge so it never leaves the box. */}
          {f.likely !== null && (
            <Label v={f.likely} pct={pct} top="4.4rem" className="font-semibold text-primary max-md:hidden">
              Expected cumulative {two(f.likely)}
            </Label>
          )}
          {f.now !== null && (
            <Label v={f.now} pct={pct} top="5.5rem" className="text-muted-foreground max-md:hidden">
              Today {two(f.now)}
            </Label>
          )}
        </div>
      </div>
      <div className="relative mx-1 mt-1 h-4 text-xs text-muted-foreground tabular-nums">
        {f.ticks.map((t, i) => (
          <span
            key={t}
            className={`absolute ${i === 0 ? "" : i === f.ticks.length - 1 ? "-translate-x-full" : "-translate-x-1/2"}`}
            style={{ left: at(t) }}
          >
            {two(t)}
          </span>
        ))}
      </div>
      {/* The key doubles as the labels: each row shows the mark as drawn on the bar, with its figure. */}
      <dl className="mt-4 space-y-1.5 text-sm tabular-nums">
        {f.likely !== null && (
          <KeyRow
            mark={<span className="h-4 w-1 rounded bg-primary" />}
            name="Expected cumulative"
            value={two(f.likely)}
            strong
          />
        )}
        {f.now !== null && (
          <KeyRow
            mark={<span className="h-4 w-[3px] rounded bg-foreground/70" />}
            name="Today (cumulative)"
            value={two(f.now)}
          />
        )}
        {f.low !== null && f.high !== null && (
          <KeyRow
            mark={<span className="h-2 w-4 rounded-full bg-primary/35" />}
            name="Range"
            value={`${two(f.low)} to ${two(f.high)}`}
          />
        )}
        {f.goal !== null && (
          <KeyRow
            mark={<span className="h-4 w-0.5 rounded bg-primary/60" />}
            name="If you hit your goals"
            value={two(f.goal)}
          />
        )}
        {shown.map((l) => (
          <KeyRow
            key={l.label}
            mark={<span className="h-4 border-l-[1.5px] border-dashed border-rule-strong" />}
            name={l.label}
            value={two(l.minGpa)}
          />
        ))}
      </dl>
    </div>
  );
}

function KeyRow({
  mark,
  name,
  value,
  strong,
}: {
  mark: React.ReactNode;
  name: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className={`flex items-center gap-3 ${strong ? "font-semibold text-primary" : ""}`}>
      <dt className="flex min-w-0 flex-1 items-center gap-2.5">
        <span className="flex w-4 shrink-0 justify-center" aria-hidden>
          {mark}
        </span>
        {name}
      </dt>
      <dd>{value}</dd>
    </div>
  );
}

function Label({
  v,
  pct,
  top,
  className,
  children,
}: {
  v: number;
  pct: (v: number) => number;
  top: string;
  className?: string;
  children: React.ReactNode;
}) {
  const p = pct(v);
  return (
    <span
      className={`absolute text-xs whitespace-nowrap tabular-nums ${className ?? ""}`}
      style={{ top, left: `${p}%`, transform: p > 55 ? "translateX(calc(-100% - 6px))" : "translateX(6px)" }}
    >
      {children}
    </span>
  );
}
