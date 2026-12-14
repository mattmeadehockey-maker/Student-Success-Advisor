import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Inter, Newsreader } from "next/font/google";
import { NAV_STORAGE_KEY } from "@/shared/app-shell/nav-state";
import { restoreHiddenScript } from "@/shared/components/hideable-state";
import { applyThemeScript } from "@/shared/theme/theme";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

/** A refined text serif used only for the name "Student Success Advisor" (see Wordmark). Open Font License. */
const newsreader = Newsreader({ variable: "--font-wordmark", subsets: ["latin"], weight: ["600", "700"] });

const APP_NAME = "Student Success Advisor";

const DESCRIPTION =
  "All your academic answers, in one place. A personal advisor for every student, and a view of who needs a human for every advising office.";

export const metadata: Metadata = {
  // Share-card image links are made absolute from the site's own address.
  metadataBase: new URL(process.env.APP_URL ?? "https://studentsuccessadvisor.com"),
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: DESCRIPTION,
  openGraph: { type: "website", siteName: APP_NAME, title: APP_NAME, description: DESCRIPTION },
  twitter: { card: "summary_large_image", title: APP_NAME, description: DESCRIPTION },
};

/** The browser's address-bar colour on phones follows the page, light or dark. */
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f5f7" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0c" },
  ],
};

// Applies the saved menu state before first paint (see NavToggle). A phone always starts with the menu closed.
const restoreNav = `try{var v=localStorage.getItem(${JSON.stringify(NAV_STORAGE_KEY)});var d=document.documentElement;if(window.innerWidth<768)d.dataset.nav="closed";else if(v==="rail"||v==="closed")d.dataset.nav="rail"}catch(e){}`;

/** The bare page. The app shell (masthead and menu) is in (app)/layout.tsx; sign-in pages have their own. */
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-nav="open"
      suppressHydrationWarning
      className={`${inter.variable} ${plexMono.variable} ${newsreader.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: restoreNav }} />
        {/* Warnings the student dismissed (see Hideable). */}
        <script dangerouslySetInnerHTML={{ __html: restoreHiddenScript }} />
        {/* The saved light / dark pick, or the device setting, before first paint (see ThemeToggle). */}
        <script dangerouslySetInnerHTML={{ __html: applyThemeScript }} />
      </head>
      <body className="bg-background text-foreground">{children}</body>
    </html>
  );
}
