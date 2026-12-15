import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { NoCourses } from "@/shared/app-shell/no-data";
import { getCurrentStudent } from "@/shared/data/courses";
import { getStatisticsContext } from "@/shared/data/statistics";
import { getSemesterChoice } from "@/shared/semester/server";
import { singleSemesterId } from "@/shared/semester/choice";
import { institutionOfStudent } from "@/shared/institution/institutions";
import { connectionInfo } from "@/shared/institution/connections";
import { guessSchool } from "@/features/home/lib/school-guess";
import { getAccountSummary } from "@/shared/data/account";
import { isAdvisorSession } from "@/shared/auth/advisor";
import { isDemoActive, isPeekingDemo, isVisitorDemoActive } from "@/shared/data/demo";
import { pulseDue } from "@/shared/feedback/feedback";
import { db } from "@/shared/db/client";
import { PulseCard } from "@/features/feedback/components";
import { GoalPrompt } from "@/features/courses/components/goal-prompt";
import { getGoalPrompt } from "@/features/courses/data/goal-prompt";
import { OnboardingWizard } from "@/features/home/components/onboarding-wizard";
import { SetupChip } from "@/features/home/components/setup-chip";
import { getSetupChip, getSetupSteps } from "@/features/home/data/setup";
import { courseStep } from "@/features/home/lib/setup";
import { needsWizard } from "@/features/home/lib/onboarding";
import { SETUP_DONE, setupProgress } from "@/features/home/lib/setup-steps";
import { firstCourseWithoutScores } from "@/features/home/lib/needs-scores";
import { ScoresPrompt } from "@/features/home/components/scores-prompt";
import { SetupBar } from "@/features/home/components/setup-bar";
import { canvasConnectionStatus } from "@/features/data/canvas/config";
import { geminiConfigured } from "@/shared/gemini/config";
import { getProfile } from "@/features/home/lib/profile";
import { ChatPage, ChatPageSkeleton } from "@/features/chat/components/chat-page";

export const metadata: Metadata = { title: "Advisor" };

/**
 * Advisor: a chat about the student's own grades. Ask anything (what a letter needs, what's due, GPA, trends) and the
 * answer comes from their courses. The semester comes from the shared choice in the top bar.
 */
export default function HomePage({ searchParams }: PageProps<"/">) {
  return (
    <>
      <h1 className="sr-only">Advisor</h1>
      <Suspense fallback={<ChatPageSkeleton />}>
        <HomeContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function HomeContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const semesterId = singleSemesterId(await getSemesterChoice(await searchParams));
  const [student, ctx] = await Promise.all([getCurrentStudent(), getStatisticsContext(semesterId)]);
  const anyCourses = ctx.semesters.some((s) => s.courseCount > 0);
  const demo = (await isDemoActive()) || (await isVisitorDemoActive());
  // An advising-office account with no courses of its own has nothing to set up here: its home is the office view.
  if (!anyCourses && !demo && (await isAdvisorSession())) redirect("/advisor");
  // The sample demo has courses and nothing to set up, so it shows no "Finish setup" chip.
  // After "Skip for now" the bar offers to carry on; older accounts that never saw the five-step setup keep the chip.
  const progress = demo ? null : setupProgress(student);
  // The chip is for accounts from before the five-step setup; anyone who went through it has seen every step.
  const chip = progress || student.onboardingStep > 0 || (demo && anyCourses) ? null : getSetupChip(student);
  const bar = progress && <SetupBar done={progress.done} total={progress.total} next={progress.next} />;
  // A demo of a brand-new account (onboardingDoneAt null) shows the wizard too; the sample student never does.
  if (needsWizard(student, false)) {
    const site = canvasConnectionStatus(student.id);
    return (
      <OnboardingWizard
        firstName={student.firstName ?? ""}
        // A visitor demo marks itself in the last name; that is not a name to show.
        lastName={demo ? "" : (student.lastName ?? "")}
        school={getProfile(db, student.id).school || institutionOfStudent(db, student.id)?.name || ""}
        coveredBy={institutionOfStudent(db, student.id)?.name ?? null}
        schoolUsesCanvas={(() => {
          const s = institutionOfStudent(db, student.id);
          return !!s && !!connectionInfo(db, s.id, "canvas")?.config.baseUrl;
        })()}
        guessedSchool={guessSchool((await getAccountSummary(student.id))?.email) ?? ""}
        demo={demo}
        demoWayOut={(await isPeekingDemo()) ? "peek" : (await isVisitorDemoActive()) ? "visitor" : undefined}
        // Picks up where the student stopped; a finished setup opened again starts from the top.
        startAt={student.onboardingStep >= 1 && student.onboardingStep < SETUP_DONE ? student.onboardingStep : 1}
        platform={site.platform}
        siteConnected={!!(site.feedSet || site.siteHost)}
        scoresConnected={site.tokenSet}
        aiReady={geminiConfigured(student.id)}
      />
    );
  }
  const needsName = !demo && !student.firstName;

  if (!anyCourses) {
    return (
      <div className="flex flex-col gap-3">
        {student.firstName && !demo && (
          <p className="text-sm text-muted-foreground">Welcome back, {student.firstName}.</p>
        )}
        {needsName && (
          <p className="text-sm text-muted-foreground">
            Add your name and a few optional details in{" "}
            <Link href="/settings/account" className="text-primary underline">
              Settings → You
            </Link>
            .
          </p>
        )}
        {bar}
        {chip && <SetupChip text={chip.text} href={chip.href} />}
        <NoCourses step={courseStep(getSetupSteps(student))} />
      </div>
    );
  }

  const askPulse = !demo && pulseDue(db, student.id);
  const goalsToSet = await getGoalPrompt(student.id);
  // Courses but no scores anywhere: point at the screenshot upload (hidden for a week by "Not now").
  const needScores = demo ? null : firstCourseWithoutScores(db, student.id);
  return (
    <>
      {askPulse && <PulseCard />}
      {needScores && <ScoresPrompt courseId={needScores.id} />}
      {goalsToSet.length > 0 && <GoalPrompt courses={goalsToSet} />}
      {bar}
      {chip && <SetupChip text={chip.text} href={chip.href} />}
      <ChatPage student={student} semesterId={semesterId} />
    </>
  );
}
