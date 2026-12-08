/** Reads the text out of a PDF on this server (no key, no cost). Returns "" for a scanned PDF with no text layer. */

import { extractText, getDocumentProxy } from "unpdf";

const MAX_CHARS = 200_000;

export async function pdfText(bytes: Uint8Array): Promise<string> {
  try {
    const pdf = await getDocumentProxy(new Uint8Array(bytes));
    const { text } = await extractText(pdf, { mergePages: true });
    const clean = text
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    return clean.length < 40 ? "" : clean.slice(0, MAX_CHARS);
  } catch {
    return "";
  }
}
