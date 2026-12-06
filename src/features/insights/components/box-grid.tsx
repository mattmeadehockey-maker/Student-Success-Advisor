import { cn } from "@/shared/lib/utils";
import { EmptyInsightsProvider } from "./empty-insights";

/** The grid most tabs put their stat boxes in: three columns on a wide screen, or two with `twoColumns`. */
export function BoxGrid({ children, twoColumns = false }: { children: React.ReactNode; twoColumns?: boolean }) {
  return (
    <div className={cn("grid gap-4 md:grid-cols-2", !twoColumns && "xl:grid-cols-3")}>
      <EmptyInsightsProvider>{children}</EmptyInsightsProvider>
    </div>
  );
}
