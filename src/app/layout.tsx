import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, Source_Serif_4 } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import { Nav, NavLinks, NavToggle } from "@/components/app-shell/nav";
import { NAV_STORAGE_KEY } from "@/components/app-shell/nav-state";
import { AutoSync } from "@/components/canvas/canvas-controls";
import "./globals.css";

const plexSans = IBM_Plex_Sans({ variable: "--font-plex", subsets: ["latin"] });
const sourceSerif = Source_Serif_4({
  variable: "--font-source-serif",
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
});
const plexMono = IBM_Plex_Mono({ variable: "--font-plex-mono", subsets: ["latin"], weight: ["400", "500"] });

const APP_NAME = "Student Success Advisor";

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: "What to work on today, what's due, and where every grade stands.",
};

// Applies the saved menu state before first paint (see NavToggle).
const restoreNav = `try{if(localStorage.getItem(${JSON.stringify(NAV_STORAGE_KEY)})==="closed")document.documentElement.dataset.nav="closed"}catch(e){}`;

/**
 * The app fills the window: a masthead, the menu, and a main area that pages
 * lay out inside (`flex h-full flex-col`) instead of growing the page.
 */
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-nav="open"
      suppressHydrationWarning
      className={`${plexSans.variable} ${sourceSerif.variable} ${plexMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: restoreNav }} />
      </head>
      <body className="flex h-dvh flex-col overflow-hidden bg-background text-foreground">
        {/* Masthead: the name set in serif small caps over a thin double rule. */}
        <header className="flex h-12 short:h-10 shrink-0 items-center gap-1.5 border-b-4 border-double border-rule-strong px-2">
          <NavToggle />
          <Link
            href="/"
            className="rounded-sm px-1.5 py-1 font-serif text-[19px] font-semibold tracking-[0.01em] [font-variant-caps:small-caps] hover:text-primary"
          >
            {APP_NAME}
          </Link>
        </header>
        <div className="flex min-h-0 flex-1">
          <aside
            id="app-nav"
            data-slot="app-nav"
            className="w-48 shrink-0 border-r bg-sidebar p-2 narrow:w-14 narrow:px-1.5"
          >
            <Suspense fallback={<NavLinks pathname={null} />}>
              <Nav />
            </Suspense>
          </aside>
          <main className="min-w-0 flex-1 overflow-auto px-6 py-4 short:py-2">
            <div className="mx-auto flex h-full max-w-6xl flex-col">{children}</div>
            <AutoSync />
          </main>
        </div>
      </body>
    </html>
  );
}
