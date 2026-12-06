import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { INSIGHTS_TABS } from "./routes";

const root = path.resolve(__dirname, "../../..");

describe("Insights tabs", () => {
  it("lists the tabs in the site map's order", () => {
    expect(INSIGHTS_TABS.map((t) => t.label)).toEqual(["Trends", "Drivers", "Lost points", "Records"]);
    expect(INSIGHTS_TABS.every((t) => t.href.startsWith("/insights/"))).toBe(true);
  });

  it("has a page for every tab", () => {
    for (const t of INSIGHTS_TABS) {
      const page = path.join(root, "src/app/(app)/insights/(tabs)", t.href.replace("/insights/", ""), "page.tsx");
      expect(fs.existsSync(page), t.href).toBe(true);
    }
  });

  it("sends /insights to the first tab", () => {
    const config = fs.readFileSync(path.join(root, "next.config.ts"), "utf8");
    expect(config).toContain(`{ source: "/insights", destination: "${INSIGHTS_TABS[0].href}", permanent: false }`);
  });
});
