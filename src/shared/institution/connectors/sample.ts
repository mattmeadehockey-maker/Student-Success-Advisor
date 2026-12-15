/**
 * A stand-in source that returns invented data, so everything built on official records can run and be shown before a
 * institution grants access. Never used for a real student's account unless an admin picks it for a demo.
 */

import { fakeProgress } from "@/features/data/degree/test-fixtures";
import type { AcademicRecordSource } from "./types";

export function sampleRecordSource(): AcademicRecordSource {
  return { id: "sample", readProgress: async () => fakeProgress() };
}
