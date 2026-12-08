/**
 * A made-up transcript with the layout of a Workday "Unofficial Transcript": a header (name, student ID, date of
 * birth, program), one block per term including a summer, "Period Totals" and "Cumulative Totals" under each, an
 * "In Progress" current term and a diagonal watermark line. The name, ID and courses are invented.
 * The totals are worked out by hand from the default scale points (A 4.00, A- 3.67, B+ 3.33): the last cumulative GPA is 3.76.
 */

import type { TranscriptExtraction } from "./extraction-schema";

export const FAKE_STUDENT_ID = "00123456";
export const FAKE_BIRTH_DATE = "01/02/2003";

type Row = [code: string, title: string, grade: string, credits: number, points: number];
const t = (
  creditsEarned: number,
  gradePoints: number,
  gpaCredits: number,
  gpa: number,
): TranscriptExtraction["terms"][number]["periodTotals"] => ({ creditsEarned, gradePoints, gpaCredits, gpa });

const TERMS: { name: string; rows: Row[]; period: ReturnType<typeof t>; cumulative: ReturnType<typeof t> }[] = [
  {
    name: "Spring 2024",
    rows: [
      ["ACC 1000", "FOUNDATIONS OF ACCOUNTING", "A", 4, 16],
      ["ECN 1001", "ECONOMICS I", "A-", 4, 14.68],
      ["FME 1000", "FINANCE BASICS", "B+", 4, 13.32],
      ["MCE 1000", "MADE-UP SEMINAR", "A", 2, 8],
    ],
    period: t(14, 52, 14, 3.71),
    cumulative: t(14, 52, 14, 3.71),
  },
  {
    name: "Summer 2024",
    rows: [["MKT 2000", "MARKETING STRATEGY", "A-", 4, 14.68]],
    period: t(4, 14.68, 4, 3.67),
    cumulative: t(18, 66.68, 18, 3.7),
  },
  {
    name: "Fall 2024",
    rows: [
      ["QTM 1000", "QUANTITATIVE METHODS", "A", 4, 16],
      ["LAW 1000", "BUSINESS LAW", "B+", 4, 13.32],
      ["HSS 1000", "HISTORY OF IDEAS", "A-", 4, 14.68],
      ["ENT 1000", "ENTREPRENEURSHIP", "A", 4, 16],
    ],
    period: t(16, 60, 16, 3.75),
    cumulative: t(34, 126.68, 34, 3.73),
  },
  {
    name: "Spring 2025",
    rows: [
      ["ACC 2000", "MANAGERIAL ACCOUNTING", "A", 4, 16],
      ["FIN 2000", "CORPORATE FINANCE", "A-", 4, 14.68],
      ["OBH 2000", "ORGANIZATIONAL BEHAVIOR", "A", 4, 16],
      ["MOR 2000", "ETHICS AND SOCIETY", "A-", 2, 7.34],
      ["PED 1000", "FITNESS LAB", "P", 2, 0],
    ],
    period: t(16, 54.02, 14, 3.86),
    cumulative: t(50, 180.7, 48, 3.76),
  },
];

/** The same rows as Gemini would return them. */
export function fakeExtraction(): TranscriptExtraction {
  const past = TERMS.map((term) => ({
    name: term.name,
    courses: term.rows.map(([code, title, grade, credits, gradePoints]) => ({
      code,
      title,
      grade,
      gradeType: grade === "P" ? ("pass-fail" as const) : ("letter" as const),
      credits,
      gradePoints,
      sourceLine: `${code} ${title} ${grade} ${credits.toFixed(2)} ${gradePoints.toFixed(2)}`,
    })),
    periodTotals: term.period,
    cumulativeTotals: term.cumulative,
  }));
  return {
    program: "Undergraduate",
    terms: [
      ...past,
      {
        name: "Fall 2026",
        courses: [
          ["FIN 3520", "SECURITY VALUATION"],
          ["OBH 3000", "LEADERSHIP"],
        ].map(([code, title]) => ({
          code,
          title,
          grade: "In Progress",
          gradeType: "in-progress" as const,
          credits: 4,
          gradePoints: 0,
          sourceLine: `${code} ${title} In Progress 4.00 0.00`,
        })),
        periodTotals: t(0, 0, 0, 0),
        cumulativeTotals: t(50, 180.7, 48, 3.76),
      },
    ],
    warnings: [],
  };
}

/** The printed lines of the fake transcript, header and watermark included. */
export function fakeTranscriptLines(): string[] {
  const lines = [
    "UNOFFICIAL TRANSCRIPT",
    "Test Student",
    `Student ID: ${FAKE_STUDENT_ID}`,
    `Date of Birth: ${FAKE_BIRTH_DATE}`,
    "Made-Up College   Program: Undergraduate",
    "",
  ];
  for (const x of fakeExtraction().terms) {
    lines.push(x.name, "Course  Title  Grade  Credits  Grade Points");
    for (const c of x.courses) lines.push(c.sourceLine);
    const p = x.periodTotals!;
    const c = x.cumulativeTotals!;
    lines.push(
      `Period Totals  ${p.creditsEarned?.toFixed(2)}  ${p.gradePoints?.toFixed(2)}  ${p.gpaCredits?.toFixed(2)}  ${p.gpa?.toFixed(2)}`,
      `Cumulative Totals  ${c.creditsEarned?.toFixed(2)}  ${c.gradePoints?.toFixed(2)}  ${c.gpaCredits?.toFixed(2)}  ${c.gpa?.toFixed(2)}`,
      "",
    );
  }
  return lines;
}

/** A small valid PDF of those lines (plain Helvetica text), for tests and for trying the upload on a throwaway database. */
export function fakeTranscriptPdf(): Uint8Array {
  const esc = (s: string) => s.replace(/[\\()]/g, (m) => `\\${m}`);
  const lines = fakeTranscriptLines();
  let y = 760;
  const content = lines
    .map((l) => {
      y -= 14;
      return l ? `BT /F1 10 Tf 50 ${y} Td (${esc(l)}) Tj ET` : "";
    })
    .join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) pdf += `${String(o).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(pdf);
}
