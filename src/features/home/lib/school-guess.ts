/**
 * A guess at the student's school from their email address, to pre-fill the setup's School box. Pure, and nothing is
 * sent anywhere: it only looks at the part after the @. The student can always change it.
 */

const KNOWN: Record<string, string> = {
  "babson.edu": "Babson College",
  "harvard.edu": "Harvard University",
  "mit.edu": "MIT",
  "stanford.edu": "Stanford University",
  "umich.edu": "University of Michigan",
  "bu.edu": "Boston University",
  "bc.edu": "Boston College",
  "nyu.edu": "New York University",
  "northeastern.edu": "Northeastern University",
  "tufts.edu": "Tufts University",
  "brown.edu": "Brown University",
  "yale.edu": "Yale University",
  "cornell.edu": "Cornell University",
  "upenn.edu": "University of Pennsylvania",
  "umass.edu": "UMass",
};

const WEBMAIL = new Set([
  "gmail.com",
  "yahoo.com",
  "outlook.com",
  "hotmail.com",
  "icloud.com",
  "me.com",
  "aol.com",
  "proton.me",
  "protonmail.com",
  "live.com",
]);

/** The school an address suggests, or null (webmail, or no clear school). */
export function guessSchool(email: string | null | undefined): string | null {
  const at = (email ?? "").trim().toLowerCase().lastIndexOf("@");
  if (at < 0) return null;
  const domain = (email as string)
    .trim()
    .toLowerCase()
    .slice(at + 1);
  if (!domain || WEBMAIL.has(domain)) return null;
  // A department address (cs.babson.edu) belongs to the same school.
  const parts = domain.split(".");
  for (let i = 0; i < parts.length - 1; i++) {
    const known = KNOWN[parts.slice(i).join(".")];
    if (known) return known;
  }
  if (parts.length >= 2 && parts[parts.length - 1] === "edu") {
    const name = parts[parts.length - 2];
    if (name.length >= 4) return name.charAt(0).toUpperCase() + name.slice(1);
  }
  return null;
}
