import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EmptySemester } from "./empty-semester";

describe("EmptySemester", () => {
  it("names the semester and points to the Courses page", () => {
    const html = renderToStaticMarkup(h(EmptySemester, { name: "Spring 2027" }));
    expect(html).toContain("Spring 2027 has no courses yet.");
    expect(html).toContain('href="/courses"');
    expect(html).toContain("ui-empty-page");
  });

  it("still makes sense when the semester has no name", () => {
    const html = renderToStaticMarkup(h(EmptySemester, { name: null }));
    expect(html).toContain("This semester has no courses yet.");
  });
});
