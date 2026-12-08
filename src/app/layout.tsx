import type { Metadata } from "next";
import { IBM_Plex_Mono, Inter } from "next/font/google";
import { NAV_STORAGE_KEY } from "@/shared/app-shell/nav-state";
import { restoreGpaScript } from "@/features/courses/components/gpa-state";
import { restoreHiddenScript } from "@/shared/components/hideable-state";
import { applyThemeScript } from "@/shared/theme/theme";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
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
const restoreNav = `try{var v=localStorage.getItem(${JSON.stringify(NAV_STORAGE_KEY)});if(v==="closed"||(v===null&&window.innerWidth<768))document.documentElement.dataset.nav="closed"}catch(e){}`;

/** The bare page. The app shell (masthead and menu) is in (app)/layout.tsx; sign-in pages have their own. */
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-nav="open"
      suppressHydrationWarning
      className={`${inter.variable} ${plexMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: restoreNav }} />
        {/* Whether the Gradebook's Courses tab's GPA section was hidden (see GpaToggle). */}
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
