/** One card of the site tour. `links` are where the card's setup work happens; each closes the tour when followed. */
export interface TourStep {
  title: string;
  body: string;
  /** A short list shown under the body. */
  points?: string[];
  links?: { href: string; label: string }[];
}

/** localStorage key that remembers the welcome tour has been shown ("1"). */
export const TOUR_STORAGE_KEY = "tour-seen";

/** Fired on window to open the tour from anywhere. */
export const TOUR_OPEN_EVENT = "open-tour";

/** The tour, in the order of the menu: first the setup in Settings, then each page, with what it is for. */
export const TOUR_STEPS: readonly TourStep[] = [
  {
    title: "Welcome to Student Success Advisor",
    body: "This tour takes about a minute. It shows what each page is for and what to set up first. You can skip it now and reopen it any time from the Tour button at the top of the page.",
  },
  {
    title: "Start in Settings",
    body: "The app is only as useful as the data it has. Add these first, in any order; each takes a few minutes.",
    points: [
      "Links & API connectors: connect Canvas, Moodle, Blackboard or any calendar so due dates arrive on their own, and add your free Gemini key.",
      "Upload your syllabi and transcript at the bottom of that same page so Gemini can read the grading breakdown, drops, dates and your full GPA history.",
      "Grade scale and Daily plan: set your school's letter cutoffs and the most study time you want planned in one day.",
    ],
    links: [
      { href: "/settings/connections#links", label: "Connect course site" },
      { href: "/settings/connections#api", label: "Add Gemini key" },
      { href: "/settings/connections#upload", label: "Upload syllabi and transcript" },
      { href: "/settings", label: "All settings" },
    ],
  },
  {
    title: "Home: what to do today",
    body: "Home answers one question: what should I work on now? It starts with where each course stands, then the one thing to do first, what is due soon, and anything that needs a heads up.",
    links: [{ href: "/", label: "Open Home" }],
  },
  {
    title: "Courses: your GPA and every course",
    body: "See your current semester GPA, your cumulative GPA, and what the cumulative becomes if this semester's grades stay as they are. Each course opens to a grade breakdown, a target, and what it takes to reach it. The GPA section can be hidden.",
    links: [{ href: "/courses", label: "Open Courses" }],
  },
  {
    title: "Insights: patterns in your grades",
    body: "Charts and findings built from your graded work: trends, what costs you the most points, and how your habits line up with your scores. Each box leads with its finding; open Show detail for the evidence. Dismiss any warning you have read.",
    links: [{ href: "/insights/trends", label: "Open Insights" }],
  },
  {
    title: "Planner: what to do next",
    body: "Focus ranks where effort pays off most: the points needed for the next letter in each course. This week lays out the days ahead, the recommendations and today's tasks. Semester plans your whole term and the GPA you would need to reach a goal.",
    links: [{ href: "/planner", label: "Open Planner" }],
  },
  {
    title: "Journal and Data",
    body: "The round button on every page adds a journal entry: a trip, a busy stretch, a game. The Planner uses entries to suggest what to finish beforehand. Data shows what the app imported and whether anything needs your review.",
    links: [
      { href: "/journal", label: "Open Journal" },
      { href: "/data", label: "Open Data" },
    ],
  },
  {
    title: "You're ready",
    body: "Connect your course site, upload a syllabus or two, and the rest fills in. Use the menu to move around, the semester dropdown at the top to switch terms, and the sun or moon button for light and dark. The Tour button reopens this at any time.",
    links: [{ href: "/settings", label: "Go to Settings" }],
  },
];
