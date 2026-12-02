import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { GraduationCap } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { Nav, NavLinks } from "@/components/app-shell/nav";
import { AutoSync } from "@/components/canvas/canvas-controls";
import "./globals.css";

const geistSans = Geist({ variable: "--font-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Student Success Dashboard", template: "%s · Student Success" },
  description: "What to work on today, what's due, and where every grade stands.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-background text-foreground md:flex-row">
        <aside className="border-b bg-muted/30 px-4 py-3 md:sticky md:top-0 md:h-screen md:w-56 md:shrink-0 md:border-r md:border-b-0 md:py-6">
          <Link href="/" className="mb-4 flex items-center gap-2 px-3 font-semibold">
            <GraduationCap className="size-5" aria-hidden />
            <span>Student Success</span>
          </Link>
          <Suspense fallback={<NavLinks pathname={null} />}>
            <Nav />
          </Suspense>
        </aside>
        <main className="min-w-0 flex-1 px-4 py-6 md:px-10 md:py-8">
          <div className="mx-auto max-w-6xl">{children}</div>
          <AutoSync />
        </main>
      </body>
    </html>
  );
}
