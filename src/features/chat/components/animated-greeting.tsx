"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { GREETINGS } from "../lib/greetings";

/**
 * The Advisor's opening line. Each time the Advisor screen is shown (first load, or coming back to it from another
 * page) it picks a different built-in line at random and fades it in word by word. The server's line is only a
 * placeholder that holds the space, so nothing jumps; reduced-motion visitors get the line without the movement.
 */
export function AnimatedGreeting({ initial, capitalize }: { initial: string; capitalize: boolean }) {
  const pathname = usePathname();
  const [state, setState] = useState<{ line: string; n: number } | null>(null);

  useEffect(() => {
    if (pathname !== "/") return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- picks a random line once the screen is shown
    setState((prev) => {
      const others = GREETINGS.filter((g) => g !== (prev?.line ?? initial));
      return { line: others[Math.floor(Math.random() * others.length)], n: (prev?.n ?? 0) + 1 };
    });
  }, [pathname, initial]);

  const raw = state?.line ?? initial;
  const text = capitalize ? raw.charAt(0).toUpperCase() + raw.slice(1) : raw;
  return (
    <span key={state?.n ?? 0} className={state ? undefined : "invisible"} aria-label={text}>
      {text.split(" ").map((w, i) => (
        <span key={i} aria-hidden className="greet-word" style={{ "--i": i } as React.CSSProperties}>
          {w}{" "}
        </span>
      ))}
    </span>
  );
}
