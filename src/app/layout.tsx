import type { Metadata } from "next";
import { IBM_Plex_Mono, Lato } from "next/font/google";
import { NAV_STORAGE_KEY } from "@/shared/app-shell/nav-state";
import { restoreGpaScript } from "@/features/courses/components/gpa-state";
import { restoreHiddenScript } from "@/shared/components/hideable-state";
import { applyThemeScript } from "@/shared/theme/theme";
import "./globals.css";

const lato = Lato({ variable: "--font-lato", subsets: ["latin"], weight: ["400", "700", "900"] });
const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

const APP_NAME = "Student Success Advisor";

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: "What to work on today, what's due, and where every grade stands.",
};

// Applies the saved menu state before first paint (see NavToggle).
const restoreNav = `try{if(localStorage.getItem(${JSON.stringify(NAV_STORAGE_KEY)})==="closed")document.documentElement.dataset.nav="closed"}catch(e){}`;

/** The bare page. The app shell (masthead and menu) is in (app)/layout.tsx; sign-in pages have their own. */
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-nav="open"
      suppressHydrationWarning
      className={`${lato.variable} ${plexMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: restoreNav }} />
        {/* Whether the Courses page's GPA section was hidden (see GpaToggle). */}
        <script dangerouslySetInnerHTML={{ __html: restoreGpaScript }} />
        {/* Warnings the student dismissed (see Hideable). */}
        <script dangerouslySetInnerHTML={{ __html: restoreHiddenScript }} />
        {/* The saved light / dark pick, or the device setting, before first paint (see ThemeToggle). */}
        <script dangerouslySetInnerHTML={{ __html: applyThemeScript }} />
      </head>
      <body className="bg-background text-foreground">{children}</body>
    </html>
  );
}
