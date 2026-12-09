"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { cn } from "@/shared/lib/utils";
import { chooseTheme, subscribeTheme, themeChoice } from "./theme-toggle";

const OPTIONS = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
  { value: "system", label: "Match my device", Icon: Monitor },
] as const;

/** Light, dark or the device's setting. Saved in this browser, the same as the moon button in the top bar. */
export function AppearanceForm() {
  const choice = useSyncExternalStore(subscribeTheme, themeChoice, () => "system" as const);
  return (
    <div role="radiogroup" aria-label="Theme" className="grid grid-cols-1 gap-2 sm:grid-cols-3">
      {OPTIONS.map(({ value, label, Icon }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={choice === value}
          onClick={() => chooseTheme(value)}
          className={cn(
            "flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-ring",
            choice === value ? "border-primary bg-primary/5 font-medium" : "hover:bg-muted/50",
          )}
        >
          <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          {label}
        </button>
      ))}
    </div>
  );
}
