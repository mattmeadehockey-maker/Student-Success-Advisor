/**
 * Guesses what kind of document a PDF is from its own text (no AI, no cost): a syllabus, a transcript, or one of the
 * school documents the Advisor can read. A guess only; the student can correct it. Pure, so tests can feed it text.
 */

export type GuessedKind = "syllabus" | "transcript" | "progress" | "policy" | "handbook" | "requirements" | "other";

export interface Guess {
  kind: GuessedKind;
  /** "sure" when one kind clearly leads; otherwise the student is asked to check the type. */
  confidence: "sure" | "unsure";
}

const SIGNS: Record<Exclude<GuessedKind, "other">, [RegExp, number][]> = {
  syllabus: [
    [/\bsyllabus\b/i, 4],
    [/\boffice hours?\b/i, 3],
    [/\bgrading (scale|policy|breakdown)\b|\bgrade (breakdown|distribution|weights?)\b/i, 3],
    [/\bcourse (objectives|description|schedule|outline|learning outcomes)\b/i, 3],
    [/\b(week|session|class) \d{1,2}\b/i, 2],
    [/\b(midterm|final exam|quizzes|assignments|participation)\b/i, 2],
    [/\binstructor|professor\b/i, 1],
  ],
  transcript: [
    [/\b(official |unofficial )?(academic )?transcript\b/i, 4],
    [/\b(cumulative|term|semester) (gpa|grade point)\b/i, 4],
    [/\bcredits? (attempted|earned)\b|\bearned hours\b|\bquality points\b/i, 3],
    [/\b(fall|spring|summer|winter) (term |semester )?20\d{2}\b/i, 1],
    [/\bacademic standing|dean'?s list|degree (awarded|conferred)\b/i, 2],
  ],
  progress: [
    [/\b(academic|degree) progress\b|\bdegree audit\b/i, 5],
    [/\bnot satisfied\b/i, 4],
    [/\bregistrations used\b|\bcourses used\b/i, 4],
    [/\bremaining:?\s*\d+(\.\d+)?\s*(credits?|units?|courses?)\b/i, 2],
  ],
  handbook: [
    [/\bhandbook\b/i, 5],
    [/\btable of contents\b/i, 1],
    [/\bstudent (life|conduct|resources)\b/i, 2],
    [/\bacademic (catalog|catalogue|bulletin)\b/i, 3],
  ],
  policy: [
    [/\bpolic(y|ies)\b/i, 3],
    [/\bhonor (code|system)|academic (integrity|honesty|dishonesty)\b/i, 3],
    [/\b(withdrawal|add\/drop|pass\/fail|grade appeal|incomplete)s?\b/i, 2],
    [/\bshall|must not|is prohibited|violations?\b/i, 1],
  ],
  requirements: [
    [/\b(concentration|major|minor|degree|graduation) requirements?\b/i, 5],
    [/\brequired courses?|elective courses?|core curriculum|capstone\b/i, 3],
    [/\bcredit hours? (required|needed)|total credits\b/i, 2],
    [/\b[A-Z]{2,4}\s?\d{3,4}\b.*\b[A-Z]{2,4}\s?\d{3,4}\b/, 1],
  ],
};

/** The best guess for a document's text; looks at the first part, where titles and headings are. */
export function classifyText(text: string): Guess {
  const head = text.slice(0, 12_000);
  const scores = (Object.keys(SIGNS) as (keyof typeof SIGNS)[]).map((kind) => {
    let score = 0;
    for (const [re, weight] of SIGNS[kind]) if (re.test(head)) score += weight;
    return { kind, score };
  });
  scores.sort((a, b) => b.score - a.score);
  const [first, second] = scores;
  if (first.score < 4) return { kind: "other", confidence: "unsure" };
  return { kind: first.kind, confidence: first.score - second.score >= 3 ? "sure" : "unsure" };
}

export const FILE_KIND_LABELS: Record<GuessedKind, string> = {
  syllabus: "Syllabus",
  transcript: "Transcript",
  progress: "Degree progress report",
  policy: "School policy",
  handbook: "Handbook",
  requirements: "Degree requirements",
  other: "Other document",
};
