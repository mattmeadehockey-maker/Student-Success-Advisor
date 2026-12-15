/**
 * Reads a student's academic progress from a Workday custom report published as a web service (Report-as-a-Service),
 * the usual way an institution lets another system read records with an "integration system user". Read only: it sends GET
 * requests and nothing else.
 *
 * NOT TESTED AGAINST A REAL WORKDAY. Babson's report name, its URL and its field names are unknown until its IT team
 * creates the integration user and the report, so the caller supplies `map`, which turns the report's JSON into a
 * DegreeProgress. The checks here (https only, timeout, no redirect to another host, nothing sensitive in errors,
 * answer validated) are what can be done without that access.
 */

import { DegreeProgressSchema, type DegreeProgress } from "@/features/data/degree/types";
import { RecordSourceError, type AcademicRecordSource, type RecordRef } from "./types";

export interface WorkdayReportConfig {
  /** The report's address up to its query string, e.g. https://wd5-services1.myworkday.com/ccx/service/customreport2/<tenant>/<owner>/<report>. */
  reportUrl: string;
  /** The integration system user's name and password. Held in a secret, never in the database in clear. */
  username: string;
  password: string;
  /** The report's prompt that takes the student (its web service alias), e.g. "Student". */
  studentParam: string;
  /** Turns the report's JSON into DegreeProgress. Throws or returns something invalid to reject the answer. */
  map: (json: unknown) => unknown;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 15_000;

export function workdayReportSource(config: WorkdayReportConfig): AcademicRecordSource {
  let base: URL;
  try {
    base = new URL(config.reportUrl);
  } catch {
    throw new RecordSourceError("The Workday report address is not a web address.", "not-configured");
  }
  if (base.protocol !== "https:")
    throw new RecordSourceError("The Workday report address must use https.", "not-configured");
  if (!config.username || !config.password)
    throw new RecordSourceError("The Workday integration user is not set.", "not-configured");

  return {
    id: "workday-report",
    async readProgress(ref: RecordRef): Promise<DegreeProgress> {
      const url = new URL(base);
      url.searchParams.set("format", "json");
      url.searchParams.set(config.studentParam, ref.institutionStudentId);
      const auth = Buffer.from(`${config.username}:${config.password}`).toString("base64");
      let res: Response;
      try {
        res = await (config.fetchImpl ?? fetch)(url, {
          method: "GET",
          headers: { Authorization: `Basic ${auth}`, Accept: "application/json" },
          // A redirect could carry the credentials to another host, so refuse to follow one.
          redirect: "error",
          signal: AbortSignal.timeout(config.timeoutMs ?? DEFAULT_TIMEOUT_MS),
        });
      } catch {
        throw new RecordSourceError("Workday could not be reached.", "unreachable");
      }
      if (res.status === 401 || res.status === 403)
        throw new RecordSourceError("Workday refused the integration user.", "refused");
      if (!res.ok) throw new RecordSourceError(`Workday answered with an error (${res.status}).`, "unreachable");
      let json: unknown;
      try {
        json = await res.json();
      } catch {
        throw new RecordSourceError("Workday did not answer with JSON.", "bad-data");
      }
      let mapped: unknown;
      try {
        mapped = config.map(json);
      } catch {
        throw new RecordSourceError("The Workday report did not have the fields expected.", "bad-data");
      }
      const checked = DegreeProgressSchema.safeParse(mapped);
      if (!checked.success)
        throw new RecordSourceError("The Workday report did not have the fields expected.", "bad-data");
      return checked.data;
    },
  };
}
