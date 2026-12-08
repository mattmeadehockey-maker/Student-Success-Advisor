"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { nativeSelectClass } from "@/shared/ui/native-select";
import {
  ALL_SEMESTERS_VALUE,
  allowsAllSemesters,
  isSemesterAware,
  SCOPE_PARAM,
  SEMESTER_COOKIE,
  SEMESTER_COOKIE_MAX_AGE_S,
  SEMESTER_PARAM,
  semesterChoice,
} from "./choice";

const COOKIE_EVENT = "semester-cookie-change";

function readCookie(): string | undefined {
  const hit = document.cookie.split("; ").find((c) => c.startsWith(`${SEMESTER_COOKIE}=`));
  return hit ? decodeURIComponent(hit.slice(SEMESTER_COOKIE.length + 1)) : undefined;
}

function writeCookie(value: string) {
  document.cookie = `${SEMESTER_COOKIE}=${encodeURIComponent(value)}; path=/; max-age=${SEMESTER_COOKIE_MAX_AGE_S}; samesite=lax`;
  window.dispatchEvent(new Event(COOKIE_EVENT));
}

const subscribe = (onChange: () => void) => {
  window.addEventListener(COOKIE_EVENT, onChange);
  return () => window.removeEventListener(COOKIE_EVENT, onChange);
};

/**
 * The one semester dropdown, in the top bar. It shows only on pages whose content depends on the semester, offers
 * "All semesters" only where that view exists (Insights), keeps the choice in the address and remembers it in a
 * cookie for the next visit. `initialCookie` is the cookie as the server saw it, so the first paint matches.
 */
export function SemesterSelect({
  semesters,
  defaultId,
  initialCookie,
}: {
  semesters: { id: string; name: string }[];
  defaultId: string | null;
  initialCookie: string | undefined;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const cookie = useSyncExternalStore(subscribe, readCookie, () => initialCookie);
  const aware = isSemesterAware(pathname);
  const allowAll = allowsAllSemesters(pathname);
  const choice = semesterChoice(Object.fromEntries(searchParams.entries()), cookie);
  const urlValue =
    searchParams.get(SCOPE_PARAM) === ALL_SEMESTERS_VALUE ? ALL_SEMESTERS_VALUE : searchParams.get(SEMESTER_PARAM);

  // A link that names a semester (or All semesters) becomes the remembered choice too.
  useEffect(() => {
    if (!aware || !urlValue || urlValue === cookie) return;
    if (urlValue === ALL_SEMESTERS_VALUE && !allowAll) return;
    if (urlValue !== ALL_SEMESTERS_VALUE && !semesters.some((s) => s.id === urlValue)) return;
    writeCookie(urlValue);
  }, [aware, allowAll, urlValue, cookie, semesters]);

  if (!aware || semesters.length === 0) return null;

  const known = choice.semesterId && semesters.some((s) => s.id === choice.semesterId) ? choice.semesterId : null;
  // Where All semesters isn't offered, a remembered "All semesters" shows the default semester (what those pages load).
  const value = choice.all && allowAll ? ALL_SEMESTERS_VALUE : (known ?? defaultId ?? "");

  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="sr-only">Semester</span>
      <select
        className={nativeSelectClass}
        value={value}
        data-slot="semester-select"
        onChange={(e) => {
          const next = e.target.value;
          writeCookie(next);
          const params = new URLSearchParams(window.location.search);
          if (next === ALL_SEMESTERS_VALUE) {
            params.set(SCOPE_PARAM, ALL_SEMESTERS_VALUE);
            params.delete(SEMESTER_PARAM);
          } else {
            params.delete(SCOPE_PARAM);
            params.set(SEMESTER_PARAM, next);
          }
          router.push(`${pathname}?${params.toString()}`);
        }}
      >
        {semesters.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
        {allowAll && <option value={ALL_SEMESTERS_VALUE}>All semesters</option>}
      </select>
    </label>
  );
}
