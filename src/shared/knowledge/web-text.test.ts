import { describe, expect, it, vi } from "vitest";
import { extractLinks, htmlToText, pageTitle, readWebAddress, WebReadError, MAX_PAGES } from "./web-text";

vi.mock("server-only", () => ({}));

const page = (title: string, body: string, extra = "") =>
  `<html><head><title>${title} | Babson College</title><script>var x = 1;</script></head><body>
   <header><a href="/courses">Courses</a></header><nav><a href="/programs">Programs</a></nav>
   <main><h1>${title}</h1>${body}${extra}</main><footer>Contact us</footer></body></html>`;

const INDEX = page(
  "Concentrations",
  "<p>Pick up to two concentrations. Each is four courses.</p>" +
    '<ul><li><a href="/concentration/finance">Finance Concentration</a></li>' +
    '<li><a href="/concentration/marketing#top">Marketing Concentration</a></li>' +
    '<li><a href="https://other.example.com/x">Elsewhere</a></li>' +
    '<li><a href="/concentration/finance">Finance again</a></li>' +
    '<li><a href="/search?q=a">Search</a></li><li><a href="mailto:a@b.c">mail</a></li>' +
    '<li><a href="/files/guide.zip">zip</a></li></ul>',
);
const FINANCE = page(
  "Finance Concentration",
  "<p>Finance requires four courses: FIN 3510, FIN 3520, FIN 3525 and one elective chosen with an adviser.</p>",
);
const MARKETING = page(
  "Marketing Concentration",
  "<p>Marketing requires MKT 3600, MKT 3605 and two electives from the approved list.</p>",
);

const html = (body: string, init: ResponseInit = {}) =>
  new Response(body, { status: 200, headers: { "content-type": "text/html; charset=utf-8" }, ...init });

const site = (pages: Record<string, string>) =>
  vi.fn(async (input: string | URL | Request) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const hit = pages[url];
    return hit === undefined ? new Response("nope", { status: 404 }) : html(hit);
  }) as unknown as typeof fetch;

const publicLookup = async () => ["93.184.216.34"];

describe("htmlToText", () => {
  it("keeps headings, paragraphs and list items and drops menus, scripts and the footer", () => {
    const t = htmlToText(FINANCE);
    expect(t).toContain("Finance Concentration");
    expect(t).toContain("FIN 3510, FIN 3520");
    expect(t).not.toMatch(/Courses|Programs|Contact us|var x/);
  });
  it("puts list items and table cells on readable lines and decodes entities", () => {
    const t = htmlToText(
      "<main><ul><li>One &amp; two</li><li>Three</li></ul><table><tr><td>A</td><td>B&nbsp;C</td></tr></table></main>",
    );
    expect(t.split("\n")).toEqual(["One & two", "Three", "A | B C"]);
  });
  it("names the page from its heading, else its title without the site suffix", () => {
    expect(pageTitle(FINANCE)).toBe("Finance Concentration");
    expect(pageTitle("<title>Honors policy | Babson</title><p>x</p>")).toBe("Honors policy");
  });
});

describe("extractLinks", () => {
  it("keeps same-site pages once each, without fragments, searches, files, mail or menu links", () => {
    expect(extractLinks(INDEX, "https://catalog.example.edu/concentrations-list")).toEqual([
      "https://catalog.example.edu/concentration/finance",
      "https://catalog.example.edu/concentration/marketing",
    ]);
  });
});

describe("readWebAddress", () => {
  const base = "https://catalog.example.edu";
  const pages = {
    [`${base}/concentrations-list`]: INDEX,
    [`${base}/concentration/finance`]: FINANCE,
    [`${base}/concentration/marketing`]: MARKETING,
  };

  it("reads one page", async () => {
    const r = await readWebAddress(`${base}/concentration/finance`, {
      fetchImpl: site(pages),
      lookup: publicLookup,
    });
    expect(r.pages.map((p) => p.title)).toEqual(["Finance Concentration"]);
    expect(r.text).toContain("FIN 3520");
  });

  it("follows the links on an index page and puts each page's title above its text", async () => {
    const r = await readWebAddress(`${base}/concentrations-list`, {
      followLinks: true,
      fetchImpl: site(pages),
      lookup: publicLookup,
    });
    expect(r.pages.map((p) => p.title).sort()).toEqual([
      "Concentrations",
      "Finance Concentration",
      "Marketing Concentration",
    ]);
    expect(r.text).toContain("Marketing Concentration\nMarketing requires MKT 3600");
    expect(r.skipped).toEqual([]);
  });

  it("notes a linked page that fails and still uses the rest", async () => {
    const r = await readWebAddress(`${base}/concentrations-list`, {
      followLinks: true,
      fetchImpl: site({ ...pages, [`${base}/concentration/marketing`]: undefined as never }),
      lookup: publicLookup,
    });
    expect(r.pages).toHaveLength(2);
    expect(r.skipped[0].reason).toMatch(/couldn't be loaded/);
  });

  it("stops at the page limit", async () => {
    const links = Array.from({ length: 60 }, (_, i) => `<li><a href="/p/${i}">P${i}</a></li>`).join("");
    const all: Record<string, string> = {
      [`${base}/idx`]: page("Index", `<p>${"intro text ".repeat(10)}</p><ul>${links}</ul>`),
    };
    for (let i = 0; i < 60; i++)
      all[`${base}/p/${i}`] = page(`P${i}`, `<p>${"Body text for the page. ".repeat(4)}</p>`);
    const r = await readWebAddress(`${base}/idx`, { followLinks: true, fetchImpl: site(all), lookup: publicLookup });
    expect(r.pages).toHaveLength(MAX_PAGES);
    expect(r.skipped[0].reason).toMatch(/over the 40-page limit/);
  });

  it("cuts off at the size limit and says so", async () => {
    const r = await readWebAddress(`${base}/concentrations-list`, {
      followLinks: true,
      maxChars: 300,
      fetchImpl: site(pages),
      lookup: publicLookup,
    });
    expect(r.truncated).toBe(true);
    expect(r.text.length).toBeLessThan(400);
  });

  it("refuses an address that resolves to a private network, and a redirect that leads there", async () => {
    await expect(
      readWebAddress(`${base}/concentrations-list`, { fetchImpl: site(pages), lookup: async () => ["10.0.0.5"] }),
    ).rejects.toThrow(/isn't a public website/);

    let calls = 0;
    const lookup = async (h: string) => (h === "internal.example.edu" ? ["169.254.169.254"] : ["93.184.216.34"]);
    const redirecting = vi.fn(async () => {
      calls++;
      return new Response(null, { status: 302, headers: { location: "https://internal.example.edu/secret" } });
    }) as unknown as typeof fetch;
    await expect(readWebAddress(`${base}/x`, { fetchImpl: redirecting, lookup })).rejects.toThrow(
      /isn't a public website/,
    );
    expect(calls).toBe(1);
  });

  it("gives up after too many redirects", async () => {
    const loop = vi.fn(
      async () => new Response(null, { status: 301, headers: { location: `${base}/again` } }),
    ) as unknown as typeof fetch;
    await expect(readWebAddress(`${base}/a`, { fetchImpl: loop, lookup: publicLookup })).rejects.toThrow(
      /too many times/,
    );
  });

  it("explains when the page has no text, is not a page, is too large, or is not an address", async () => {
    const empty = site({ [`${base}/e`]: "<html><body><div id='app'></div><script>render()</script></body></html>" });
    await expect(readWebAddress(`${base}/e`, { fetchImpl: empty, lookup: publicLookup })).rejects.toThrow(
      /Paste its text/,
    );

    const image = vi.fn(
      async () => new Response("x", { headers: { "content-type": "image/png" } }),
    ) as unknown as typeof fetch;
    await expect(readWebAddress(`${base}/i`, { fetchImpl: image, lookup: publicLookup })).rejects.toThrow(
      /isn't a web page/,
    );

    const big = vi.fn(async () => html("a".repeat(3 * 1024 * 1024))) as unknown as typeof fetch;
    await expect(readWebAddress(`${base}/b`, { fetchImpl: big, lookup: publicLookup })).rejects.toThrow(/too large/);

    await expect(readWebAddress("not a link", { fetchImpl: site({}), lookup: publicLookup })).rejects.toBeInstanceOf(
      WebReadError,
    );
  });
});
