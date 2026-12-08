const EXAM_PATTERN = /\b(exam|midterm|final)\b/i;

export function isExamTitle(title: string): boolean {
  return EXAM_PATTERN.test(title);
}
