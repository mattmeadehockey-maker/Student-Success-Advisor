import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CONFIDENCE_THRESHOLDS } from "@/shared/config";
import { StatBox } from "./stat-box";

// The dismiss button saves to the account through a server action; the markup tests never click it.
vi.mock("@/shared/warnings/actions", () => ({ dismissWarning: () => Promise.resolve() }));
import { ShowDetail } from "./show-detail";

const enough = CONFIDENCE_THRESHOLDS.high;
const chart = h("p", null, "THE CHART");

describe("StatBox progressive disclosure", () => {
  it("shows the finding and keeps the evidence behind Show detail, not rendered until opened", () => {
    const html = renderToStaticMarkup(
      h(StatBox, { id: "box", title: "Box", sampleSize: enough, takeaway: "Exams run 7.6 pts below homework." }, chart),
    );
    expect(html).toContain("Exams run 7.6 pts below homework.");
    expect(html).toContain("Show detail");
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain("THE CHART");
  });

  it("shows the evidence from the start for a box that is a tool (detailOpen)", () => {
    const html = renderToStaticMarkup(
      h(StatBox, { title: "Box", sampleSize: enough, takeaway: "A finding.", detailOpen: true }, chart),
    );
    expect(html).toContain("THE CHART");
    expect(html).not.toContain("Show detail");
  });

  it("shows the content of a box that has no one-line finding", () => {
    const html = renderToStaticMarkup(h(StatBox, { title: "Box", sampleSize: enough }, chart));
    expect(html).toContain("THE CHART");
    expect(html).not.toContain("Show detail");
  });

  it("says how many graded scores a thin box needs, from the config, and how many there are", () => {
    const html = renderToStaticMarkup(h(StatBox, { title: "Box", sampleSize: 1, takeaway: "Hidden." }, chart));
    // Outside a tab's grid a thin box is a single line saying what it waits for.
    expect(html).toContain(`Needs at least ${CONFIDENCE_THRESHOLDS.low} graded scores; there is 1 so far.`);
    expect(html).not.toContain("Hidden.");
    expect(html).not.toContain("THE CHART");
  });
});

describe("ShowDetail", () => {
  it("renders its content when open by default, with the control saying Hide detail", () => {
    const html = renderToStaticMarkup(h(ShowDetail, { defaultOpen: true, children: chart }));
    expect(html).toContain("THE CHART");
    expect(html).toContain("Hide detail");
    expect(html).toContain('aria-expanded="true"');
  });
});
