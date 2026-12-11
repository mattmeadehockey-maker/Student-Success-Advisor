import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Markdown, type Citation } from "./markdown";

const md = (source: string, citations?: Citation[]) =>
  renderToStaticMarkup(createElement(Markdown, { source, citations }));

const citations = [
  { n: 1, title: "Babson Concentrations 2026-27", href: "/library/abc" },
  { n: 2, title: "Journal, 2026-10-10", href: null },
];

describe("citations in answers", () => {
  it("shows a cited source as a small raised number that links to it", () => {
    const html = md("Legal Studies needs 4 courses[1].", citations);
    expect(html).toContain("<sup");
    expect(html).toContain('href="/library/abc"');
    expect(html).toContain("Source 1: Babson Concentrations 2026-27");
    expect(html).not.toContain("[1]");
  });

  it("works inside bold, lists and tables, and without a link", () => {
    const text = "**You're halfway there[2].**\n\n- LAW 3504[1]\n\n| A | B |\n|---|---|\n| x[1] | y |";
    const html = md(text, citations);
    expect(html.match(/<sup/g)).toHaveLength(3);
    expect(html).toContain("Source 2: Journal, 2026-10-10");
  });

  it("leaves bracketed numbers that aren't sources as text", () => {
    expect(md("Read chapter [3] first.", citations)).toContain("[3]");
    expect(md("Array [1] here.")).toContain("[1]");
  });
});
