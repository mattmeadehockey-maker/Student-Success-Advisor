import { describe, expect, it } from "vitest";
import { decide, localClock, type PolicyInput } from "./policy";
import type { Candidate } from "./types";

// Wednesday 2026-12-09, 15:00 in New York (20:00 UTC): inside quiet hours' allowed window.
const NOW = new Date("2026-12-09T20:00:00Z");
const H = 3_600_000;
const D = 24 * H;

const cand = (kind: string, key = `${kind}:x`, extra: Partial<Candidate> = {}): Candidate => ({
  kind,
  dedupeKey: key,
  facts: ["a fact"],
  build: () => null,
  ...extra,
});

function input(over: Partial<PolicyInput> = {}): PolicyInput {
  return {
    now: NOW,
    timeZone: "America/New_York",
    prefs: {
      cadence: "normal",
      kindsOff: [],
      pausedUntil: null,
      unsubscribedAt: null,
      recapDay: null,
      recapHour: null,
    },
    suppressed: false,
    tags: [],
    lastActiveAt: new Date(NOW.getTime() - 5 * D),
    betweenTerms: false,
    history: [],
    kindOverrides: {},
    candidates: [],
    ...over,
  };
}

const run = (over: Partial<PolicyInput>) => decide(input(over));
const reasonOf = (r: ReturnType<typeof decide>, kind: string) =>
  r.decisions.find((d) => d.candidate.kind === kind)?.reason;

describe("localClock", () => {
  it("reads the weekday and hour where the student is", () => {
    expect(localClock(NOW, "America/New_York")).toEqual({ weekday: 3, hour: 15 });
    expect(localClock(NOW, "Asia/Tokyo")).toEqual({ weekday: 4, hour: 5 });
    expect(localClock(NOW, "Pacific/Honolulu")).toEqual({ weekday: 3, hour: 10 });
  });
  it("handles daylight saving: the same UTC hour is a different local hour in summer", () => {
    expect(localClock(new Date("2026-07-08T20:00:00Z"), "America/New_York").hour).toBe(16);
  });
  it("falls back to New York for an unknown time zone", () => {
    expect(localClock(NOW, "Mars/Olympus").hour).toBe(15);
  });
  it("never reports hour 24", () => {
    expect(localClock(new Date("2026-12-09T05:00:00Z"), "America/New_York").hour).toBe(0);
  });
});

describe("blocking reasons", () => {
  const c = [cand("grade_moved")];
  it("sends a plain candidate", () => {
    expect(run({ candidates: c }).send?.kind).toBe("grade_moved");
  });
  it("suppressed address", () =>
    expect(reasonOf(run({ suppressed: true, candidates: c }), "grade_moved")).toBe("suppressed"));
  it("unsubscribed", () =>
    expect(
      reasonOf(
        run({ prefs: { ...input().prefs, unsubscribedAt: NOW }, candidates: [cand("canvas_broken")] }),
        "canvas_broken",
      ),
    ).toBe("unsubscribed"));
  it("do_not_email tag", () =>
    expect(reasonOf(run({ tags: ["do_not_email"], candidates: c }), "grade_moved")).toBe("tag_blocked"));
  it("paused blocks non-service but not service", () => {
    const prefs = { ...input().prefs, pausedUntil: new Date(NOW.getTime() + D) };
    expect(reasonOf(run({ prefs, candidates: c }), "grade_moved")).toBe("paused");
    expect(run({ prefs, candidates: [cand("canvas_broken")] }).send?.kind).toBe("canvas_broken");
  });
  it("an expired pause no longer blocks", () => {
    const prefs = { ...input().prefs, pausedUntil: new Date(NOW.getTime() - 1) };
    expect(run({ prefs, candidates: c }).send?.kind).toBe("grade_moved");
  });
  it("kind the student turned off", () =>
    expect(
      reasonOf(run({ prefs: { ...input().prefs, kindsOff: ["grade_moved"] }, candidates: c }), "grade_moved"),
    ).toBe("kind_off"));
  it("kind an admin disabled", () =>
    expect(reasonOf(run({ kindOverrides: { grade_moved: { enabled: false } }, candidates: c }), "grade_moved")).toBe(
      "kind_disabled",
    ));
  it("service email cannot be switched off by the student", () => {
    expect(
      run({ prefs: { ...input().prefs, kindsOff: ["canvas_broken"] }, candidates: [cand("canvas_broken")] }).send?.kind,
    ).toBe("canvas_broken");
  });
  it("unknown kind", () => expect(reasonOf(run({ candidates: [cand("nope")] }), "nope")).toBe("unknown_kind"));
  it("same dedupe key already sent", () =>
    expect(
      reasonOf(
        run({
          history: [{ kind: "grade_moved", dedupeKey: "grade_moved:x", at: new Date(NOW.getTime() - 30 * D) }],
          candidates: c,
        }),
        "grade_moved",
      ),
    ).toBe("duplicate"));
});

describe("cadence", () => {
  it("off sends no non-service email", () =>
    expect(
      reasonOf(
        run({ prefs: { ...input().prefs, cadence: "off" }, candidates: [cand("deadline_heads_up")] }),
        "deadline_heads_up",
      ),
    ).toBe("cadence"));
  it("light allows deadlines but not grade changes", () => {
    const prefs = { ...input().prefs, cadence: "light" as const };
    expect(
      run({ prefs, candidates: [cand("deadline_heads_up")], lastActiveAt: new Date(NOW.getTime() - 5 * D) }).send?.kind,
    ).toBe("deadline_heads_up");
    expect(reasonOf(run({ prefs, candidates: [cand("grade_moved")] }), "grade_moved")).toBe("cadence");
  });
  it("minimal allows only the recap", () => {
    const prefs = { ...input().prefs, cadence: "minimal" as const };
    expect(reasonOf(run({ prefs, candidates: [cand("deadline_heads_up")] }), "deadline_heads_up")).toBe("cadence");
  });
  it("service email ignores cadence", () =>
    expect(run({ prefs: { ...input().prefs, cadence: "off" }, candidates: [cand("canvas_broken")] }).send?.kind).toBe(
      "canvas_broken",
    ));
});

describe("activity", () => {
  it("skips a nudge when they used the site in the last day", () =>
    expect(
      reasonOf(
        run({ lastActiveAt: new Date(NOW.getTime() - 3 * H), candidates: [cand("deadline_heads_up")] }),
        "deadline_heads_up",
      ),
    ).toBe("recently_active"));
  it("does not apply the recently-active rule to non-nudges", () =>
    expect(run({ lastActiveAt: new Date(NOW.getTime() - 3 * H), candidates: [cand("grade_moved")] }).send?.kind).toBe(
      "grade_moved",
    ));
  it("lapsed students only get service email", () => {
    const lastActiveAt = new Date(NOW.getTime() - 61 * D);
    expect(reasonOf(run({ lastActiveAt, candidates: [cand("winback")] }), "winback")).toBe("lapsed");
    expect(run({ lastActiveAt, candidates: [cand("canvas_broken")] }).send?.kind).toBe("canvas_broken");
  });
  it("pauses academic email between terms", () => {
    expect(reasonOf(run({ betweenTerms: true, candidates: [cand("grade_moved")] }), "grade_moved")).toBe(
      "between_terms",
    );
    expect(run({ betweenTerms: true, candidates: [cand("winback")] }).send?.kind).toBe("winback");
  });
  it("skips when a push for the same thing was delivered", () =>
    expect(reasonOf(run({ candidates: [cand("grade_moved", "g", { pushDelivered: true })] }), "grade_moved")).toBe(
      "push_delivered",
    ));
});

describe("timing", () => {
  it("holds non-recap email outside 8am-8pm local", () => {
    const late = new Date("2026-12-10T03:00:00Z"); // 10 pm in New York
    expect(reasonOf(run({ now: late, candidates: [cand("grade_moved")] }), "grade_moved")).toBe("quiet_hours");
    const early = new Date("2026-12-09T12:00:00Z"); // 7 am
    expect(reasonOf(run({ now: early, candidates: [cand("grade_moved")] }), "grade_moved")).toBe("quiet_hours");
  });
  it("uses the student's own zone", () => {
    // 20:00 UTC is 5 am in Tokyo the next day: quiet there, fine in New York.
    expect(reasonOf(run({ timeZone: "Asia/Tokyo", candidates: [cand("grade_moved")] }), "grade_moved")).toBe(
      "quiet_hours",
    );
  });
  it("sends the recap only in its two-hour window on the right day", () => {
    const sunday6pm = new Date("2026-12-13T23:30:00Z"); // Sunday 6:30 pm New York
    expect(run({ now: sunday6pm, candidates: [cand("weekly_recap")] }).send?.kind).toBe("weekly_recap");
    expect(reasonOf(run({ now: NOW, candidates: [cand("weekly_recap")] }), "weekly_recap")).toBe("schedule");
    const sunday9pm = new Date("2026-12-14T02:00:00Z");
    expect(reasonOf(run({ now: sunday9pm, candidates: [cand("weekly_recap")] }), "weekly_recap")).toBe("schedule");
  });
  it("honours a chosen recap day and hour", () => {
    const prefs = { ...input().prefs, recapDay: 3, recapHour: 15 };
    expect(run({ prefs, candidates: [cand("weekly_recap")] }).send?.kind).toBe("weekly_recap");
  });
  it("does not double-send the recap across the fall-back DST change", () => {
    // Sunday 2026-11-01: clocks go back. 6 pm EST is 23:00 UTC; the hour before (22:00 UTC) is 5 pm EST.
    expect(
      reasonOf(run({ now: new Date("2026-11-01T22:00:00Z"), candidates: [cand("weekly_recap")] }), "weekly_recap"),
    ).toBe("schedule");
    expect(run({ now: new Date("2026-11-01T23:00:00Z"), candidates: [cand("weekly_recap")] }).send?.kind).toBe(
      "weekly_recap",
    );
  });
});

describe("budget, gap and caps", () => {
  const sent = (kind: string, hoursAgo: number, key = `${kind}:${hoursAgo}`) => ({
    kind,
    dedupeKey: key,
    at: new Date(NOW.getTime() - hoursAgo * H),
  });
  it("waits at least 48 hours after a budgeted email", () =>
    expect(reasonOf(run({ history: [sent("grade_moved", 30)], candidates: [cand("winback")] }), "winback")).toBe(
      "min_gap",
    ));
  it("allows one after the gap", () =>
    expect(run({ history: [sent("grade_moved", 50)], candidates: [cand("winback")] }).send?.kind).toBe("winback"));
  it("stops at two budgeted emails in 7 days", () =>
    expect(
      reasonOf(
        run({ history: [sent("grade_moved", 60), sent("winback", 100)], candidates: [cand("setup_nudge")] }),
        "setup_nudge",
      ),
    ).toBe("budget"));
  it("light cadence has a budget of one", () =>
    expect(
      reasonOf(
        run({
          prefs: { ...input().prefs, cadence: "light" },
          history: [sent("weekly_recap", 100)],
          candidates: [cand("deadline_heads_up")],
        }),
        "deadline_heads_up",
      ),
    ).toBe("budget"));
  it("minimal looks back two weeks", () => {
    const prefs = { ...input().prefs, cadence: "minimal" as const };
    const now = new Date("2026-12-13T23:30:00Z");
    const history = [{ kind: "weekly_recap", dedupeKey: "w1", at: new Date(now.getTime() - 8 * D) }];
    expect(reasonOf(run({ now, prefs, history, candidates: [cand("weekly_recap", "w2")] }), "weekly_recap")).toBe(
      "budget",
    );
    const older = [{ kind: "weekly_recap", dedupeKey: "w0", at: new Date(now.getTime() - 15 * D) }];
    expect(run({ now, prefs, history: older, candidates: [cand("weekly_recap", "w2")] }).send?.kind).toBe(
      "weekly_recap",
    );
  });
  it("service email is not counted against the budget", () => {
    const history = [sent("grade_moved", 60), sent("winback", 100)];
    expect(run({ history, candidates: [cand("canvas_broken")] }).send?.kind).toBe("canvas_broken");
    expect(
      reasonOf(
        run({ history: [sent("canvas_broken", 1), sent("canvas_broken", 2)], candidates: [cand("grade_moved")] }),
        "grade_moved",
      ),
    ).toBeUndefined();
  });
  it("the recap ignores the gap but not the budget", () => {
    const now = new Date("2026-12-13T23:30:00Z");
    const recent = [{ kind: "grade_moved", dedupeKey: "g", at: new Date(now.getTime() - 10 * H) }];
    expect(run({ now, history: recent, candidates: [cand("weekly_recap")] }).send?.kind).toBe("weekly_recap");
    const full = [...recent, { kind: "winback", dedupeKey: "w", at: new Date(now.getTime() - 3 * D) }];
    expect(reasonOf(run({ now, history: full, candidates: [cand("weekly_recap")] }), "weekly_recap")).toBe("budget");
  });
  it("per-kind cap", () =>
    expect(
      reasonOf(run({ history: [sent("grade_moved", 100)], candidates: [cand("grade_moved", "g2")] }), "grade_moved"),
    ).toBe("kind_cap"));
  it("admin overrides: gap, and a bigger cap", () => {
    expect(
      run({
        history: [sent("grade_moved", 30)],
        kindOverrides: { winback: { minGapHours: 12 } },
        candidates: [cand("winback")],
      }).send?.kind,
    ).toBe("winback");
    expect(
      run({
        history: [sent("grade_moved", 100)],
        kindOverrides: { grade_moved: { maxPerWindow: 2 } },
        candidates: [cand("grade_moved", "g2")],
      }).send?.kind,
    ).toBe("grade_moved");
  });
  it("site-wide budget can be raised", () =>
    expect(
      run({
        weeklyBudget: 3,
        history: [sent("grade_moved", 60), sent("winback", 100)],
        candidates: [cand("setup_nudge")],
      }).send?.kind,
    ).toBe("setup_nudge"));
});

describe("choosing one", () => {
  it("sends the highest priority and marks the rest outranked", () => {
    const r = run({ candidates: [cand("winback"), cand("grade_moved"), cand("deadline_heads_up")] });
    expect(r.send?.kind).toBe("deadline_heads_up");
    expect(reasonOf(r, "grade_moved")).toBe("outranked");
    expect(reasonOf(r, "winback")).toBe("outranked");
  });
  it("service email beats everything", () =>
    expect(run({ candidates: [cand("deadline_heads_up"), cand("canvas_broken")] }).send?.kind).toBe("canvas_broken"));
  it("a blocked high-priority candidate does not stop a lower one", () => {
    const r = run({
      lastActiveAt: new Date(NOW.getTime() - 2 * H),
      candidates: [cand("deadline_heads_up"), cand("grade_moved")],
    });
    expect(r.send?.kind).toBe("grade_moved");
  });
  it("sends nothing when nothing qualifies", () => expect(run({ candidates: [] }).send).toBeNull());
});

describe("test tag", () => {
  const tags = ["test"];
  it("ignores quiet hours, cadence, budget and gap", () => {
    const late = new Date("2026-12-10T05:00:00Z");
    const history = [1, 2, 3].map((n) => ({
      kind: "winback",
      dedupeKey: `w${n}`,
      at: new Date(late.getTime() - n * H),
    }));
    const prefs = { ...input().prefs, cadence: "off" as const };
    expect(run({ now: late, tags, prefs, history, candidates: [cand("grade_moved")] }).send?.kind).toBe("grade_moved");
  });
  it("still respects unsubscribe and do_not_email", () => {
    expect(reasonOf(run({ tags: ["test", "do_not_email"], candidates: [cand("grade_moved")] }), "grade_moved")).toBe(
      "tag_blocked",
    );
    expect(
      reasonOf(
        run({ tags, prefs: { ...input().prefs, unsubscribedAt: NOW }, candidates: [cand("grade_moved")] }),
        "grade_moved",
      ),
    ).toBe("unsubscribed");
  });
});
