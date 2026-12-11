import { describe, expect, it } from "vitest";
import { PREVIEWS } from "@/features/email/preview-fixtures";

const SITE = "https://example.test";

describe("every email template", () => {
  for (const [kind, p] of Object.entries(PREVIEWS)) {
    describe(kind, () => {
      const msg = p.build(SITE);

      it("uses the brand: bronze rule and button, logo from the site, dark-mode styles", () => {
        expect(msg.html).toContain("#7d6035");
        expect(msg.html).toContain(`${SITE}/icons/icon-192.png`);
        expect(msg.html).toContain("prefers-color-scheme: dark");
        expect(msg.html).toContain('name="color-scheme"');
      });

      it("stays small enough for Gmail (under 100 KB)", () => {
        expect(Buffer.byteLength(msg.html)).toBeLessThan(100_000);
      });

      it("has a complete plain-text version with no HTML in it", () => {
        expect(msg.text.length).toBeGreaterThan(40);
        expect(msg.text).not.toMatch(/<[a-z][^>]*>/i);
        expect(msg.text).not.toContain("&amp;");
      });

      it("has absolute links only and a viewport and language set", () => {
        const links = [...msg.html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
        expect(links.length).toBeGreaterThan(0);
        for (const l of links) expect(l.startsWith("https://")).toBe(true);
        expect(msg.html).toContain('<html lang="en">');
        expect(msg.html).toContain("viewport");
      });

      it("has a subject without exclamation marks, under 70 characters", () => {
        expect(msg.subject).not.toContain("!");
        expect(msg.subject.length).toBeLessThan(70);
      });

      it("marks the layout tables as presentation and gives the logo empty alt text", () => {
        expect(msg.html).toContain('role="presentation"');
        expect(msg.html).toContain('alt=""');
      });
    });
  }

  it("every link in the plain text also appears in the HTML", () => {
    for (const p of Object.values(PREVIEWS)) {
      const msg = p.build(SITE);
      for (const url of msg.text.match(/https:\/\/\S+/g) ?? []) expect(msg.html).toContain(url.replace(/&/g, "&amp;"));
    }
  });

  it("escapes anything a student typed", () => {
    const msg = PREVIEWS.verify.build(SITE);
    expect(msg.html).not.toContain("<script");
  });
});
