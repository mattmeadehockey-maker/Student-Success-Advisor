"use client";

import { usePathname, useRouter } from "next/navigation";
import { nativeSelectClass } from "@/components/ui/native-select";

/** Chooses which semester the Statistics page shows; the choice lives in the address (?semester=…). */
export function SemesterPicker({
  semesters,
  selectedId,
}: {
  semesters: { id: string; name: string }[];
  selectedId: string | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  if (semesters.length === 0) return null;
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">Semester</span>
      <select
        className={nativeSelectClass}
        value={selectedId ?? ""}
        onChange={(e) => router.push(`${pathname}?semester=${encodeURIComponent(e.target.value)}`)}
      >
        {semesters.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
    </label>
  );
}
