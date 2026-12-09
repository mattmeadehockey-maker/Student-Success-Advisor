/** Chat titles. Pure, so the page can show a new chat's title before the server confirms it. */

export const MAX_TITLE_LENGTH = 80;
const FROM_QUESTION = 60;

/** A chat's title from its first question: one line, cut at a word to about 60 characters. */
export function titleFromQuestion(question: string): string {
  const line = question.replace(/\s+/g, " ").trim();
  if (line.length <= FROM_QUESTION) return line || "New chat";
  const cut = line.slice(0, FROM_QUESTION);
  const space = cut.lastIndexOf(" ");
  return `${(space > 30 ? cut.slice(0, space) : cut).replace(/[\s,.;:!?-]+$/, "")}…`;
}
