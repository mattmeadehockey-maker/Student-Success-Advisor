import { describe, expect, it } from "vitest";
import { buildIcs, fold } from "./ics";

const NOW = new Date("2026-12-09T12:00:00Z");

describe("buildIcs", () => {
  it("writes a timed due date in UTC and an all-day event, with CRLF line ends", () => {
    const ics = buildIcs(
      [
        {
          uid: "a1@x",
          kind: "timed",
          start: new Date("2026-12-12T04:59:00Z"),
          minutes: 30,
          summary: "OIM 2000: Problem set",
        },
        { uid: "k1@x", kind: "allday", ymd: "2026-12-31", summary: "OIM 2000: Final exam" },
      ],
      NOW,
    );
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("DTSTART:20261212T045900Z\r\nDTEND:20261212T052900Z");
    expect(ics).toContain("DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101"); // ends the next day, across the year
    expect(ics).toContain("DTSTAMP:20261209T120000Z");
    expect(ics.split("\n").every((l) => l === "" || l.endsWith("\r"))).toBe(true);
  });

  it("escapes commas, semicolons, backslashes and newlines in text", () => {
    const ics = buildIcs(
      [{ uid: "a@x", kind: "allday", ymd: "2026-12-12", summary: String.raw`Lab; part 1, a\b` + "\nnext" }],
      NOW,
    );
    expect(ics).toContain(String.raw`SUMMARY:Lab\; part 1\, a\\b\nnext`);
  });

  it("is a valid empty calendar with no events", () => {
    const ics = buildIcs([], NOW);
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).not.toContain("BEGIN:VEVENT");
  });
});

describe("fold", () => {
  it("leaves short lines alone and folds long ones at 75 bytes, even with multi-byte characters", () => {
    expect(fold("SUMMARY:short")).toBe("SUMMARY:short");
    const long = `SUMMARY:${"é".repeat(60)}`;
    const folded = fold(long);
    for (const part of folded.split("\r\n")) expect(Buffer.byteLength(part)).toBeLessThanOrEqual(75);
    expect(folded.replace(/\r\n /g, "")).toBe(long);
  });
});
