/**
 * A made-up reading of a Workday "Academic Progress" report: a program with Foundation, Core and a Finance
 * concentration, each requirement Satisfied / In Progress / Not Satisfied with the registrations counted. The courses
 * and numbers are invented. Replace or add a fixture built from a real (anonymized) Babson report once one is seen.
 */

import type { DegreeProgress } from "./types";

export const EMPTY_PROGRESS: DegreeProgress = {
  program: null,
  catalogYear: null,
  reportDate: null,
  expectedGraduation: null,
  totals: null,
  requirements: [],
  warnings: [],
};

export function fakeProgress(): DegreeProgress {
  return {
    program: "Business Administration - BS",
    catalogYear: "2024-2025",
    reportDate: "12/01/2026",
    expectedGraduation: null,
    totals: { creditsRequired: 128, creditsCompleted: 76, creditsInProgress: 16 },
    requirements: [
      {
        group: "Foundation",
        name: "Foundations of Management and Entrepreneurship",
        status: "satisfied",
        remaining: null,
        courses: [
          {
            code: "FME 1000",
            title: "Foundations of Management",
            term: "Fall 2024",
            grade: "A-",
            credits: 4,
            status: "completed",
          },
        ],
        sourceLine: "Foundations of Management and Entrepreneurship Satisfied",
      },
      {
        group: "Foundation",
        name: "Quantitative Methods",
        status: "in-progress",
        remaining: null,
        courses: [
          {
            code: "AQM 2000",
            title: "Predictive Business Analytics",
            term: "Fall 2026",
            grade: null,
            credits: 4,
            status: "in-progress",
          },
        ],
        sourceLine: "Quantitative Methods In Progress",
      },
      {
        group: "Finance Concentration",
        name: "Required Finance Courses",
        status: "not-satisfied",
        remaining: "4 credits",
        courses: [
          { code: "FIN 3520", title: "Investments", term: "Fall 2026", grade: null, credits: 4, status: "in-progress" },
        ],
        sourceLine: "Required Finance Courses Not Satisfied Remaining: 4 Credits",
      },
      {
        group: "Finance Concentration",
        name: "Finance Electives",
        status: "not-satisfied",
        remaining: "2 courses",
        courses: [],
        sourceLine: "Finance Electives Not Satisfied Remaining: 2 Courses",
      },
    ],
    warnings: [],
  };
}

/**
 * The shape of a real Babson "View My Academic Progress" reading (checked December 2026): three sections (the
 * program and two concentrations), the overall credit total kept with no courses, transfer credit with no term and
 * grade "TR", and requirements that print no courses (the GPA requirement). The requirement names follow Babson's
 * public curriculum; the courses chosen, grades, terms and credit totals are invented.
 */
export function babsonStyleProgress(): DegreeProgress {
  const course = (
    code: string,
    title: string,
    term: string | null,
    grade: string | null,
    credits: number,
  ): DegreeProgress["requirements"][number]["courses"][number] => ({
    code,
    title,
    term,
    grade,
    credits,
    status: grade ? "completed" : "in-progress",
  });
  const UG = "Undergraduate Program Requirements";
  return {
    program: "Babson College/Undergraduate (Undergraduate Program/Finance Concentration/Legal Studies Concentration)",
    catalogYear: "01/16/2024",
    reportDate: "12/12/2026",
    expectedGraduation: null,
    totals: { creditsRequired: 128, creditsCompleted: 88, creditsInProgress: 24 },
    requirements: [
      {
        group: UG,
        name: "FME 1000/FME 1001 (First Year) or EPS 1000/MOB 1010 (Transfer)",
        status: "satisfied",
        remaining: null,
        courses: [
          course("FME 1000", "FOUNDS MGMT & EPS", "Fall 2023", "A-", 4),
          course("FME 1001", "FOUNDS MGMT & EPS", "Spring 2024", "B+", 4),
        ],
        sourceLine: "FME 1000/FME 1001 (First Year) or EPS 1000/MOB 1010 (Transfer) Satisfied",
      },
      {
        group: UG,
        name: "AQM 2000: Predictive Business Analytics",
        status: "in-progress",
        remaining: null,
        courses: [course("AQM 2000", "PREDICT BUS ANALYTIC", "Fall 2026", null, 4)],
        sourceLine: "AQM 2000: Predictive Business Analytics In Progress",
      },
      {
        group: UG,
        name: "LTA 20XX: Intermediate Literature and the Arts",
        status: "satisfied",
        remaining: null,
        courses: [course("LTA 2050", "LIT & THE ART INTRM", null, "TR", 3)],
        sourceLine: "LTA 20XX: Intermediate Literature and the Arts Satisfied",
      },
      {
        group: UG,
        name: "20 Elective Credits (Override Assigned)",
        status: "in-progress",
        remaining: "Minimum 2 Credit(s)",
        courses: [
          course("COM 3511", "BUSINESS PRESENT", "Fall 2025", "A", 2),
          course("FIN 4510", "CORP FIN MODELING", "Spring 2027", null, 4),
        ],
        sourceLine: "20 Elective Credits (Override Assigned) In Progress Minimum 2 Credit(s)",
      },
      {
        group: UG,
        name: "Total Credits Required (128)",
        status: "in-progress",
        remaining: null,
        courses: [],
        sourceLine: "Total Credits Required (128) In Progress",
      },
      {
        group: UG,
        name: "Undergraduate GPA Requirement",
        status: "satisfied",
        remaining: null,
        courses: [],
        sourceLine: "Undergraduate GPA Requirement Satisfied",
      },
      {
        group: "Finance Concentration Requirements",
        name: "Finance Concentration - Requirements",
        status: "in-progress",
        remaining: "Minimum 2 Credit(s)",
        courses: [course("FIN 3520", "SECURITY VALUATION", "Fall 2026", null, 4)],
        sourceLine: "Finance Concentration - Requirements In Progress Minimum 2 Credit(s)",
      },
      {
        group: "Legal Studies Concentration Requirements",
        name: "Legal Studies Concentration - Required Courses",
        status: "in-progress",
        remaining: null,
        courses: [course("LAW 3675", "INNOVATION LAW", "Spring 2025", "B", 4)],
        sourceLine: "Legal Studies Concentration - Required Courses In Progress",
      },
      {
        group: "Legal Studies Concentration Requirements",
        name: "Legal Studies Concentration - Electives",
        status: "in-progress",
        remaining: null,
        courses: [course("LIT 4682", "HUMAN RIGHTS", "Spring 2027", null, 4)],
        sourceLine: "Legal Studies Concentration - Electives In Progress",
      },
    ],
    warnings: [],
  };
}
