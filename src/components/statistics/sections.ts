/** The Statistics page's sections, in page order. The section menu and the page both read this list. */

export interface StatsSection {
  id: string;
  number: number;
  title: string;
  blurb: string;
  /** Which build phase fills the section in (see docs/statistics-spec.md). */
  phase: number;
}

export const STATS_SECTIONS: readonly StatsSection[] = [
  { id: "where-you-stand", number: 1, title: "Where you stand", blurb: "Is your grade telling the truth?", phase: 2 },
  { id: "how-you-got-here", number: 2, title: "How you got here", blurb: "Your grades over the semester.", phase: 3 },
  {
    id: "what-drives-your-grades",
    number: 3,
    title: "What drives your grades",
    blurb: "What moves your scores up or down.",
    phase: 5,
  },
  {
    id: "where-points-leak",
    number: 4,
    title: "Where points leak",
    blurb: "Where you lose the most points.",
    phase: 6,
  },
  { id: "what-to-do-next", number: 5, title: "What to do next", blurb: "Where effort pays off most.", phase: 7 },
  {
    id: "gradebook-audit",
    number: 6,
    title: "Gradebook audit",
    blurb: "Possible errors worth double-checking.",
    phase: 8,
  },
  { id: "journal", number: 7, title: "Journal", blurb: "Notes about your weeks.", phase: 4 },
  { id: "personal-records", number: 8, title: "Personal records", blurb: "Your best moments so far.", phase: 10 },
];
