import Link from "next/link";

const TABS = [
  { href: "/institution", label: "Overview" },
  { href: "/institution/people", label: "People" },
  { href: "/institution/announcements", label: "Announcements" },
  { href: "/institution/groups", label: "Groups" },
  { href: "/institution/trends", label: "Trends" },
  { href: "/institution/activity", label: "Activity" },
  { href: "/institution/settings", label: "Settings" },
] as const;

/** The Administrator console's sections. Each page checks the Administrator guard itself. */
export default function InstitutionLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-w-0 max-w-full space-y-4">
      <nav aria-label="Institution" className="flex gap-1 overflow-x-auto border-b text-sm">
        {TABS.map((t) => (
          <Link
            key={t.href}
            href={t.href}
            className="-mb-px shrink-0 whitespace-nowrap rounded-t-md border-b-2 border-transparent px-3 py-1.5 hover:bg-muted"
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {children}
    </div>
  );
}
