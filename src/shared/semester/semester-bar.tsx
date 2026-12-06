import { getSemesterOptions, semesterCookie } from "./server";
import { SemesterSelect } from "./semester-select";

/** The top bar's semester dropdown. Reads the session and the cookie, so render it inside <Suspense>. */
export async function SemesterBar() {
  const [{ semesters, defaultId }, cookie] = await Promise.all([getSemesterOptions(), semesterCookie()]);
  return <SemesterSelect semesters={semesters} defaultId={defaultId} initialCookie={cookie} />;
}
