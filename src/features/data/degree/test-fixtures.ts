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
  totals: null,
  requirements: [],
  warnings: [],
};

export function fakeProgress(): DegreeProgress {
  return {
    program: "Business Administration - BS",
    catalogYear: "2024-2025",
    reportDate: "12/01/2026",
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
