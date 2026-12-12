/**
 * The course sites a student can connect, with the steps for finding each one's calendar feed link.
 * Plain data so the Settings page, the tests and the error messages all say the same thing.
 *
 * Canvas can also bring in scores with an access token; every other site brings in due dates and events
 * only (their student accounts can't make a grade token), so grades come from the syllabus or by hand.
 */

export const PLATFORM_IDS = ["canvas", "moodle", "blackboard", "brightspace", "google", "other"] as const;
export type PlatformId = (typeof PLATFORM_IDS)[number];

export interface PlatformGuide {
  id: PlatformId;
  /** The name students know it by. */
  label: string;
  /** One line under the picker. */
  tagline: string;
  /** Numbered steps to the feed link. */
  steps: string[];
  /** What a link from this site looks like (never a real one). */
  example: string;
  /** What students get from this connection. */
  gets: string;
  /** Things that commonly go wrong for this site. */
  tips: string[];
}

const COMMON_TIPS = [
  "The link must start with https:// (a webcal:// link works too; we convert it).",
  "The link is private: anyone who has it can see your calendar. Don't post it anywhere.",
  "If you reset or regenerate the feed in your course site, the old link stops working. Paste the new one here.",
];

export const PLATFORMS: PlatformGuide[] = [
  {
    id: "canvas",
    label: "Canvas",
    tagline: "Instructure Canvas (most schools show a link like school.instructure.com).",
    steps: [
      "Sign in to Canvas and click Calendar in the left menu.",
      "On the right side, click Calendar Feed.",
      "Click the link to select it, copy it, and paste it below.",
    ],
    example: "https://school.instructure.com/feeds/calendars/user_….ics",
    gets: "Every due date. For your scores, paste your Grades page or upload a screenshot of it, or add a Canvas key.",
    tips: [
      "If you don't see Calendar Feed, make the Calendar window wider or use the full-size browser, not the phone app.",
      ...COMMON_TIPS,
    ],
  },
  {
    id: "moodle",
    label: "Moodle",
    tagline: "Moodle (often a link like moodle.school.edu or learn.school.edu).",
    steps: [
      "Sign in to Moodle and open Calendar (from the menu, or Dashboard → Calendar).",
      "Click Import or export calendars, then the Export calendar tab.",
      "Under “Events to export” choose All events, and under “Time period” choose Recent and next 60 days (or the whole term).",
      "Click Get calendar URL, copy the link that appears, and paste it below.",
    ],
    example: "https://moodle.school.edu/calendar/export_execute.php?userid=…&authtoken=…",
    gets: "Due dates and events for your courses. Scores don't come across; paste your Grades page or upload a screenshot of it.",
    tips: [
      "Pick a time period that covers the whole term, or later due dates won't be included.",
      "The link works even though it doesn't end in .ics.",
      ...COMMON_TIPS,
    ],
  },
  {
    id: "blackboard",
    label: "Blackboard",
    tagline: "Blackboard Learn, Original or Ultra.",
    steps: [
      "Sign in to Blackboard and open Calendar.",
      "Ultra: click the gear (Calendar settings) and choose Get calendar link / Subscribe. Original: click Calendar in the top menu, then the iCal / “Subscribe” link at the top right.",
      "Copy the link and paste it below.",
    ],
    example: "https://learn.school.edu/webapps/calendar/calendarFeed/…/learn.ics",
    gets: "Due dates and events. Scores don't come across; paste your Grades page or upload a screenshot of it.",
    tips: [
      "Some schools turn calendar sharing off. If you can't find the option, ask your school's help desk.",
      ...COMMON_TIPS,
    ],
  },
  {
    id: "brightspace",
    label: "Brightspace (D2L)",
    tagline: "D2L Brightspace.",
    steps: [
      "Sign in to Brightspace and open Calendar (from the navbar or the Calendar widget).",
      "Click Subscribe (or Settings → Subscribe) and choose Subscribe to calendar / Copy link.",
      "Copy the feed link and paste it below.",
    ],
    example: "https://school.brightspace.com/d2l/le/calendar/feed/user/feed.ics?token=…",
    gets: "Due dates and events. Scores don't come across; paste your Grades page or upload a screenshot of it.",
    tips: COMMON_TIPS,
  },
  {
    id: "google",
    label: "Google, Outlook or Apple Calendar",
    tagline: "If your assignments are already in a personal calendar.",
    steps: [
      "Google Calendar: Settings → click the calendar → Integrate calendar → copy Secret address in iCal format.",
      "Outlook: Settings → Calendar → Shared calendars → Publish a calendar → copy the ICS link.",
      "Apple Calendar (iCloud): share the calendar publicly and copy the link, then change webcal:// if you like (either works).",
    ],
    example: "https://calendar.google.com/calendar/ical/…/private-…/basic.ics",
    gets: "Events and due dates that are in that calendar.",
    tips: ["Use the secret/private address, not the public one.", ...COMMON_TIPS],
  },
  {
    id: "other",
    label: "Another site",
    tagline: "Anything that gives you a calendar link.",
    steps: [
      "Look for Calendar, Export, Subscribe or iCal in your course site.",
      "Copy the link. It usually ends in .ics or starts with webcal://.",
      "Paste it below.",
    ],
    example: "https://… .ics",
    gets: "Due dates and events that appear in the feed.",
    tips: COMMON_TIPS,
  },
];

const BY_ID = new Map(PLATFORMS.map((p) => [p.id, p]));

export function isPlatformId(v: unknown): v is PlatformId {
  return typeof v === "string" && (PLATFORM_IDS as readonly string[]).includes(v);
}

/** A saved value as a platform; anything missing or unknown is Canvas (every connection predates the choice). */
export function platformOf(v: string | null | undefined): PlatformId {
  return isPlatformId(v) ? v : "canvas";
}

export function platformGuide(id: PlatformId): PlatformGuide {
  return BY_ID.get(id)!;
}

/** The short name for messages: "Canvas", "Moodle", or "your calendar" for the generic ones. */
export function platformName(id: PlatformId): string {
  return id === "google" || id === "other" ? "your calendar" : platformGuide(id).label;
}
