import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, Source_Serif_4 } from "next/font/google";
import { NAV_STORAGE_KEY } from "@/components/app-shell/nav-state";
import "./globals.css";

const plexSans = IBM_Plex_Sans({ variable: "--font-plex", subsets: ["latin"] });
const sourceSerif = Source_Serif_4({
  variable: "--font-source-serif",
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
});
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
      className={`${plexSans.variable} ${sourceSerif.variable} ${plexMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: restoreNav }} />
      </head>
      <body className="bg-background text-foreground">{children}</body>
    </html>
  );
}
