/**
 * The little Markdown the chat's answers use: paragraphs, **bold**, _italic_, bullet and numbered lists, and simple
 * tables. Text only: nothing in an answer becomes HTML, a link or an image. `parseBlocks` is pure for the tests.
 */

import Link from "next/link";
import { Fragment, type ReactNode } from "react";

export type Block =
  | { kind: "p"; text: string }
  | { kind: "ul"; items: string[] }
  | { kind: "ol"; items: string[] }
  | { kind: "table"; head: string[]; rows: string[][] };

const BULLET = /^\s*[-*•]\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;
const TABLE_ROW = /^\s*\|.*\|\s*$/;
const TABLE_RULE = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
const HEADING = /^\s*#{1,6}\s+/;

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());

export function parseBlocks(source: string): Block[] {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) blocks.push({ kind: "p", text: para.join(" ") });
    para = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) {
      flush();
      continue;
    }
    if (TABLE_ROW.test(line) && i + 1 < lines.length && TABLE_RULE.test(lines[i + 1])) {
      flush();
      const head = cells(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && TABLE_ROW.test(lines[i])) rows.push(cells(lines[i++]));
      i--;
      blocks.push({ kind: "table", head, rows });
      continue;
    }
    const bullet = BULLET.exec(line);
    const numbered = bullet ? null : NUMBERED.exec(line);
    if (bullet || numbered) {
      flush();
      const kind = bullet ? "ul" : "ol";
      const last = blocks.at(-1);
      const text = (bullet ?? numbered)![1];
      if (last && last.kind === kind) last.items.push(text);
      else blocks.push({ kind, items: [text] });
      continue;
    }
    // A continuation line of a list item stays with it.
    const last = blocks.at(-1);
    if (!para.length && last && (last.kind === "ul" || last.kind === "ol") && /^\s{2,}/.test(line)) {
      last.items[last.items.length - 1] += ` ${line.trim()}`;
      continue;
    }
    para.push(line.replace(HEADING, "").trim());
  }
  flush();
  return blocks;
}

/** A cited source, as parseReply numbers it. */
export interface Citation {
  n: number;
  title: string;
  href: string | null;
}

/** A citation number: a small raised figure, a link to the source when it has a page. */
function Cite({ c, n }: { c: Citation | undefined; n: string }) {
  const cls = "ml-px align-super text-[0.7em] leading-none font-medium text-primary tabular-nums";
  if (!c) return <sup className={cls}>{n}</sup>;
  return (
    <sup className={cls}>
      {c.href ? (
        <Link href={c.href} title={c.title} aria-label={`Source ${n}: ${c.title}`} className="hover:underline">
          {n}
        </Link>
      ) : (
        <span title={c.title} aria-label={`Source ${n}: ${c.title}`}>
          {n}
        </span>
      )}
    </sup>
  );
}

/** **bold**, __bold__, *italic*, _italic_, and citations [1] when `citations` is given; anything else is literal. */
export function renderInline(text: string, citations?: readonly Citation[]): ReactNode[] {
  const out: ReactNode[] = [];
  const pattern =
    /\*\*(.+?)\*\*|__(.+?)__|(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])|(?<![\w])_(?!\s)(.+?)(?<!\s)_(?![\w])|\[(\d{1,2})\]/g;
  let at = 0;
  let key = 0;
  for (const m of text.matchAll(pattern)) {
    // A bracketed number that isn't one of this answer's sources stays literal text.
    if (m[5] !== undefined && !citations?.some((c) => c.n === Number(m[5]))) continue;
    if (m.index > at) out.push(text.slice(at, m.index));
    const bold = m[1] ?? m[2];
    if (m[5] !== undefined) out.push(<Cite key={key++} n={m[5]} c={citations?.find((c) => c.n === Number(m[5]))} />);
    else if (bold !== undefined)
      out.push(
        <strong key={key++} className="font-semibold text-foreground">
          {renderInline(bold, citations)}
        </strong>,
      );
    else out.push(<em key={key++}>{m[3] ?? m[4]}</em>);
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}

export function Markdown({ source, citations }: { source: string; citations?: readonly Citation[] }) {
  return (
    <>
      {parseBlocks(source).map((b, i) => {
        switch (b.kind) {
          case "p":
            return <p key={i}>{renderInline(b.text, citations)}</p>;
          case "ul":
          case "ol": {
            const List = b.kind === "ul" ? "ul" : "ol";
            return (
              <List
                key={i}
                className={`flex flex-col gap-1 pl-5 ${b.kind === "ul" ? "list-disc" : "list-decimal"} marker:text-muted-foreground`}
              >
                {b.items.map((item, j) => (
                  <li key={j} className="pl-1">
                    {renderInline(item, citations)}
                  </li>
                ))}
              </List>
            );
          }
          case "table":
            return (
              <div key={i} className="overflow-x-auto rounded-xl border">
                <table className="w-full text-left text-sm tabular-nums">
                  <thead className="bg-muted/60">
                    <tr>
                      {b.head.map((h, j) => (
                        <th key={j} className="px-3 py-2 font-medium">
                          {renderInline(h, citations)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {b.rows.map((row, j) => (
                      <tr key={j} className="border-t">
                        {row.map((c, k) => (
                          <td key={k} className="px-3 py-2">
                            <Fragment>{renderInline(c, citations)}</Fragment>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
        }
      })}
    </>
  );
}
