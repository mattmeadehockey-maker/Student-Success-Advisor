"use client";

import { usePathname, useRouter } from "next/navigation";
import { nativeSelectClass } from "@/components/ui/native-select";

const ALL = "all";

/**
 * One dropdown for which semester Statistics shows, with "All semesters" as the last choice. The choice lives in the
 * address (?semester=… or ?scope=all) and keeps the open tab.
 */
export function SemesterPicker({
  semesters,
  selectedId,
  scope,
}: {
  semesters: { id: string; name: string }[];
  selectedId: string | null;
  scope: "this" | "all";
}) {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="sr-only">Semester</span>
      <select
        className={nativeSelectClass}
        value={scope === "all" ? ALL : (selectedId ?? "")}
        onChange={(e) => {
          const params = new URLSearchParams(window.location.search);
          if (e.target.value === ALL) {
            params.set("scope", "all");
            params.delete("semester");
          } else {
            params.delete("scope");
            params.set("semester", e.target.value);
          }
          router.push(`${pathname}?${params.toString()}`);
        }}
      >
        {semesters.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
        <option value={ALL}>All semesters</option>
      </select>
    </label>
  );
}
