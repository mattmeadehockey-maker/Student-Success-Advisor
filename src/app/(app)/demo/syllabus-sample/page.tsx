import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeader } from "@/shared/app-shell/page-header";
import { buildSeedData } from "@/shared/db/seed-data";
import { buttonVariants } from "@/shared/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";

export const metadata: Metadata = { title: "Sample syllabus reading" };

/**
 * What reading a syllabus looks like, with the demo's CHEM 201 as the example. It is a fixed page (nothing is read or
 * saved), so it costs no AI and works for anyone in the demo.
 */
export default function SyllabusSamplePage() {
  return (
    <Suspense fallback={null}>
      <SampleBody />
    </Suspense>
  );
}

async function SampleBody() {
  // The sample's dates are worked out from today, so the page is built per request, never ahead of time.
  await connection();
  const course = buildSeedData().courses.find((c) => c.code.startsWith("CHEM")) ?? buildSeedData().courses[0];
  const total = course.categories.reduce((n, c) => n + c.weight, 0);
  return (
    <>
      <PageHeader
        title={`${course.code}: the syllabus, read`}
        description="This is what you check after uploading a syllabus. Nothing counts until you confirm."
      />
      <div className="max-w-3xl space-y-4">
        <Card size="sm">
          <CardHeader>
            <CardTitle>Grading weights</CardTitle>
            <CardDescription className="text-xs">Found in the syllabus. They add up to {total}%.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y text-sm">
              {course.categories.map((c) => (
                <li key={c.name} className="flex items-baseline justify-between gap-4 py-2">
                  <span>
                    <span className="font-medium">{c.name}</span>
                    {c.dropLowest > 0 && (
                      <span className="ml-2 rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
                        drops the lowest {c.dropLowest}
                      </span>
                    )}
                    {c.notes && <span className="block text-xs text-muted-foreground">{c.notes}</span>}
                  </span>
                  <span className="figure tabular-nums">{c.weight}%</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        {course.rules.length > 0 && (
          <Card size="sm">
            <CardHeader>
              <CardTitle>Rules it found</CardTitle>
              <CardDescription className="text-xs">Each one comes with the sentence it was read from.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {course.rules.map((r) => (
                <div key={r.description}>
                  <p className="font-medium">{r.description}</p>
                  <p className="mt-0.5 border-l-2 pl-3 text-xs text-muted-foreground italic">
                    &ldquo;{r.sourceQuote}&rdquo;
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
        {course.keyDates.length > 0 && (
          <Card size="sm">
            <CardHeader>
              <CardTitle>Key dates</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="divide-y text-sm">
                {course.keyDates.map((k) => (
                  <li key={k.title + k.date} className="flex justify-between gap-4 py-2">
                    <span>{k.title}</span>
                    <span className="text-muted-foreground tabular-nums">{k.date}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/signup" className={buttonVariants({ size: "lg" })}>
            Do this with my own syllabus
          </Link>
          <Link href="/settings/uploads" className="text-sm font-medium underline underline-offset-4">
            Back
          </Link>
        </div>
      </div>
    </>
  );
}
