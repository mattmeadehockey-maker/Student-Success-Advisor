/** Time zone names (IANA, like "America/Chicago"): which are accepted, and the list the picker shows. */

/** The canonical spelling of a time zone, or null if it isn't one the runtime knows. */
export function canonicalTimeZone(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const name = input.trim();
  if (!name || name.length > 64) return null;
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: name }).resolvedOptions().timeZone;
  } catch {
    return null;
  }
}

/** Every zone for the picker, sorted, with UTC added (the runtime's list leaves it out). */
export function allTimeZones(): string[] {
  const zones = new Set(Intl.supportedValuesOf("timeZone"));
  zones.add("UTC");
  return [...zones].sort();
}

/** "America/New_York" → "America / New York" for the picker. */
export function zoneLabel(zone: string): string {
  return zone.replace(/_/g, " ").replace(/\//g, " / ");
}
