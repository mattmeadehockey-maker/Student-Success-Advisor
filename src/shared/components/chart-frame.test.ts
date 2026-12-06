import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ChartFrame, ChartSkeleton } from "./chart-frame";

const plot = h("p", null, "THE PLOT");

describe("ChartFrame", () => {
  it("serves the chart's summary and a skeleton, not the drawing, before it is on screen", () => {
    const html = renderToStaticMarkup(h(ChartFrame, { label: "Grade by week, 81% to 92%.", children: plot }));
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Grade by week, 81% to 92%."');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('data-slot="chart-skeleton"');
    expect(html).not.toContain("THE PLOT");
  });

  it("takes its height from the chart size tokens, medium by default", () => {
    expect(renderToStaticMarkup(h(ChartFrame, { label: "x", children: plot }))).toContain("height:var(--chart-md)");
    expect(renderToStaticMarkup(h(ChartFrame, { label: "x", size: "lg", children: plot }))).toContain(
      "height:var(--chart-lg)",
    );
    expect(renderToStaticMarkup(h(ChartFrame, { label: "x", size: "sm", children: plot }))).toContain(
      "height:var(--chart-sm)",
    );
  });

  it("uses an exact height when one is given", () => {
    expect(renderToStaticMarkup(h(ChartFrame, { label: "x", height: 240, children: plot }))).toContain("height:240px");
    expect(renderToStaticMarkup(h(ChartFrame, { label: "x", height: "100%", children: plot }))).toContain(
      "height:100%",
    );
  });
});

describe("ChartSkeleton", () => {
  it("is hidden from screen readers and fills its frame", () => {
    const html = renderToStaticMarkup(h(ChartSkeleton));
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain("size-full");
  });
});
