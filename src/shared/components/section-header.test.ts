import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SectionHeader } from "./section-header";

describe("SectionHeader", () => {
  it("renders a level-2 heading with the id a section's aria-labelledby points at", () => {
    const html = renderToStaticMarkup(h(SectionHeader, { id: "standing-title", title: "Course standing" }));
    expect(html).toContain('<h2 id="standing-title" class="ui-section-title">Course standing</h2>');
    expect(html).toContain('class="mb-3"');
    expect(html).not.toContain("ui-section-description");
  });

  it("renders a level-3 heading, a description and a class of its own when asked", () => {
    const html = renderToStaticMarkup(
      h(SectionHeader, {
        id: "b",
        title: "Backups",
        description: "What can still save a grade.",
        level: 3,
        className: "mb-1",
      }),
    );
    expect(html).toContain('<h3 id="b"');
    expect(html).toContain('<p class="ui-section-description">What can still save a grade.</p>');
    expect(html).toContain('class="mb-1"');
    expect(html).not.toContain("mb-3");
  });
});
