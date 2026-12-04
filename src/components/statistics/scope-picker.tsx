"use client";

import { usePathname, useRouter } from "next/navigation";
import { nativeSelectClass } from "@/components/ui/native-select";

/** Chooses between this semester and every semester; the choice lives in the address (?scope=all) and keeps the open tab. */
export function ScopePicker({ scope }: { scope: "this" | "all" }) {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">Show</span>
      <select
        className={nativeSelectClass}
        value={scope}
        onChange={(e) => {
          const params = new URLSearchParams(window.location.search);
          if (e.target.value === "all") params.set("scope", "all");
          else params.delete("scope");
          const query = params.toString();
          router.push(query ? `${pathname}?${query}` : pathname);
        }}
      >
        <option value="this">This semester</option>
        <option value="all">All semesters</option>
      </select>
    </label>
  );
}
