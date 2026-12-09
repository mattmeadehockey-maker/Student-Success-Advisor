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
  const shown = lines.filter((l) => l.scope !== "semester" && inRange(l.minGpa));
  // Now goes left of its tick and Likely right, so the two read apart even when they are 0.02 apart.
  const nowLeft = f.now !== null && f.likely !== null ? f.now <= f.likely : true;

  return (
    <div>
      <div
        className="relative mx-1 h-28"
        role="img"
        aria-label={[
          f.now !== null && `Now ${two(f.now)}`,
          f.likely !== null && `likely ${two(f.likely)}`,
          f.low !== null && f.high !== null && `range ${two(f.low)} to ${two(f.high)}`,
          f.goal !== null && `if you hit your goals ${two(f.goal)}`,
        ]
          .filter(Boolean)
          .join(", ")}
      >
        {shown.map((l) => (
          <div
            key={l.label}
            className="absolute top-3 h-16 border-l-[1.5px] border-dashed border-rule-strong"
            style={{ left: at(l.minGpa) }}
          >
            <span
              className={`absolute -top-4 text-[11px] whitespace-nowrap text-muted-foreground ${pct(l.minGpa) > 70 ? "right-1" : "left-1"}`}
            >
              {l.label} {two(l.minGpa)}
            </span>
          </div>
        ))}
        <div className="absolute inset-x-0 top-10 h-1.5 rounded-full bg-muted" />
        {f.low !== null && f.high !== null && (
          <div
            className="absolute top-10 h-1.5 rounded-full bg-primary/25"
            style={{ left: at(f.low), width: `calc(${at(f.high)} - ${at(f.low)})` }}
          />
        )}
        {f.goal !== null && (
          <span
            className="absolute top-[2.15rem] h-5 w-0.5 -translate-x-1/2 rounded bg-primary/45"
            style={{ left: at(f.goal) }}
          />
        )}
        {f.now !== null && (
          <span
            className="absolute top-8 h-6 w-0.5 -translate-x-1/2 rounded bg-muted-foreground"
            style={{ left: at(f.now) }}
          />
        )}
        {f.likely !== null && (
          <span
            className="absolute top-7 h-7 w-[3px] -translate-x-1/2 rounded bg-primary"
            style={{ left: at(f.likely) }}
          />
        )}

        {f.now !== null && (
          <Label v={f.now} at={at} side={nowLeft ? "left" : "right"} row={0} className="text-muted-foreground">
            Now {two(f.now)}
          </Label>
        )}
        {f.likely !== null && (
          <Label v={f.likely} at={at} side={nowLeft ? "right" : "left"} row={0} className="font-semibold text-primary">
            Likely {two(f.likely)}
          </Label>
        )}
        {f.low !== null && f.high !== null && (
          <Label v={f.low} at={at} side="left" row={1} className="text-muted-foreground">
            Range {two(f.low)}–{two(f.high)}
          </Label>
        )}
        {f.goal !== null && (
          <Label v={f.goal} at={at} side="right" row={1} className="text-muted-foreground">
            If you hit your goals {two(f.goal)}
          </Label>
        )}
      </div>
      <div className="relative mx-1 h-4 text-[11px] text-muted-foreground tabular-nums">
        {f.ticks.map((t) => (
          <span key={t} className="absolute -translate-x-1/2" style={{ left: at(t) }}>
            {two(t)}
          </span>
        ))}
      </div>
    </div>
  );
}

function Label({
  v,
  at,
  side,
  row,
  className,
  children,
}: {
  v: number;
  at: (v: number) => string;
  side: "left" | "right";
  row: 0 | 1;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={`absolute text-xs whitespace-nowrap tabular-nums ${row === 0 ? "top-[3.6rem]" : "top-[4.8rem]"} ${className ?? ""}`}
      style={{ left: at(v), transform: side === "left" ? "translateX(calc(-100% - 6px))" : "translateX(6px)" }}
    >
      {children}
    </span>
  );
}
