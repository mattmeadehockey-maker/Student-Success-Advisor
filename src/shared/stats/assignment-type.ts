/**
 * What kind of work a category holds, from its name. The keyword lists live only here, so every
 * statistic that groups by type (exam vs homework, performance by type) agrees.
 *
 * Order matters: the first kind that matches wins, so "Final Project" is a project and "Final Exam" is an exam.
 */

export const ASSIGNMENT_TYPES = ["exam", "quiz", "homework", "project", "participation", "other"] as const;
export type AssignmentType = (typeof ASSIGNMENT_TYPES)[number];

export const ASSIGNMENT_TYPE_LABEL: Record<AssignmentType, string> = {
  exam: "Exams",
  quiz: "Quizzes",
  homework: "Homework",
  project: "Projects",
  participation: "Participation",
  other: "Other",
};

const RULES: { type: Exclude<AssignmentType, "other">; pattern: RegExp }[] = [
  { type: "quiz", pattern: /\bquiz(zes)?\b/i },
  { type: "participation", pattern: /\b(participation|attendance|engagement|clickers?)\b/i },
  {
    type: "project",
    pattern: /\b(projects?|papers?|presentations?|pitch(es)?|briefings?|cases?|reports?|deliverables?)\b/i,
  },
  { type: "exam", pattern: /\b(exams?|midterms?|finals?)\b/i },
  { type: "homework", pattern: /\b(homework|hw|problem sets?|psets?|assignments?|exercises?)\b/i },
];

export function assignmentTypeOf(categoryName: string): AssignmentType {
  for (const rule of RULES) if (rule.pattern.test(categoryName)) return rule.type;
  return "other";
}
