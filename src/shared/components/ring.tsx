import { cn } from "@/shared/lib/utils";

/** A thin progress ring with the value in the middle. `fraction` is 0–1. Decorative: pair it with visible text. */
export function Ring({
  fraction,
  children,
  size = 132,
  stroke = 7,
  className,
  tone = "primary",
}: {
  fraction: number;
  children?: React.ReactNode;
  size?: number;
  stroke?: number;
  className?: string;
  tone?: "primary" | "warn";
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const f = Math.min(1, Math.max(0, fraction));
  return (
    <div className={cn("relative grid place-items-center", className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-muted" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - f)}
          className={tone === "warn" ? "stroke-amber-600" : "stroke-primary"}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}
