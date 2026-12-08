/** How many hours an assignment takes: its own estimate, or a default by kind and weight. Feeds the busy-week load. */

import { isExamTitle } from "./exam-title";
import { BIG_ITEM_SHARE } from "@/shared/config";

/** Hour estimates used when an item has none. */
export const DEFAULT_HOURS = { finalExam: 8, exam: 5, writing: 6, bigOther: 4, small: 1 };

export interface SizedItem {
  title: string;
  estimatedHours: number | null;
  /** 0–100. */
  shareOfFinal: number;
}

const WRITING = /\b(essay|paper|project|report|presentation|proposal|portfolio|thesis)\b/i;
const FINAL = /\bfinal\b/i;

/** The item's estimate, or a default by kind and weight. Writing first: "Final Research Project" is a project. */
export function effectiveHours(item: SizedItem): number {
  if (item.estimatedHours != null && item.estimatedHours > 0) return item.estimatedHours;
  if (WRITING.test(item.title)) return DEFAULT_HOURS.writing;
  if (isExamTitle(item.title)) return FINAL.test(item.title) ? DEFAULT_HOURS.finalExam : DEFAULT_HOURS.exam;
  return item.shareOfFinal >= BIG_ITEM_SHARE ? DEFAULT_HOURS.bigOther : DEFAULT_HOURS.small;
}
