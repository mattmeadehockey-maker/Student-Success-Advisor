import { describe, expect, it } from "vitest";
import { rowsToText, sniffImage } from "./grades-image";
import { mergePictureTexts, parseGradesPaste } from "./paste-grades";

const pad = (head: number[]) => Uint8Array.from([...head, ...new Array(16).fill(0)]);

describe("sniffImage", () => {
  it("knows PNG, JPEG and WebP from their first bytes", () => {
    expect(sniffImage(pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(sniffImage(pad([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffImage(pad([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]))).toBe("image/webp");
  });

  it("refuses a PDF, a script renamed .png, a RIFF that is not WebP, and tiny files", () => {
    expect(sniffImage(pad([0x25, 0x50, 0x44, 0x46, 0x2d]))).toBeNull();
    expect(sniffImage(new TextEncoder().encode("<script>alert(1)</script>"))).toBeNull();
    expect(sniffImage(pad([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45]))).toBeNull();
    expect(sniffImage(new Uint8Array([0x89, 0x50]))).toBeNull();
  });
});

describe("rowsToText", () => {
  it("writes name, score and points with tabs, a dash for no score and EX for excused", () => {
    const { text, kept, dropped } = rowsToText([
      { name: "Quiz 1", score: 18, outOf: 20, excused: false },
      { name: "Midterm", score: null, outOf: 100, excused: false },
      { name: "Lab 2", score: 5, outOf: 10, excused: true },
    ]);
    expect(text).toBe("Quiz 1\t18\t20\nMidterm\t-\t100\nLab 2\tEX\t10");
    expect([kept, dropped]).toEqual([3, 0]);
  });

  it("drops rows with no name or no points, and keeps odd characters in names out of the columns", () => {
    const { text, dropped } = rowsToText([
      { name: "  ", score: 1, outOf: 2, excused: false },
      { name: "Extra credit", score: 3, outOf: null, excused: false },
      { name: "Ch 1\tReading, part 2", score: 4.5, outOf: 5, excused: false },
    ]);
    expect(text).toBe("Ch 1 Reading, part 2\t4.5\t5");
    expect(dropped).toBe(2);
  });

  it("round-trips through the paste reader, including a 25-row table", () => {
    const rows = Array.from({ length: 25 }, (_, i) => ({
      name: `Assignment ${i + 1}`,
      score: i % 5 === 0 ? null : i,
      outOf: 10 + i,
      excused: i === 7,
    }));
    const parsed = parseGradesPaste(rowsToText(rows).text);
    expect(parsed.skipped).toBe(0);
    expect(parsed.rows).toHaveLength(25);
    expect(parsed.rows[1]).toEqual({ title: "Assignment 2", score: 1, points: 11, excused: false });
    expect(parsed.rows[0]).toMatchObject({ score: null, points: 10 });
    expect(parsed.rows[7]).toMatchObject({ excused: true, score: null });
  });
});

describe("mergePictureTexts", () => {
  it("drops lines already seen in an earlier picture, keeps repeats within one", () => {
    const a = "Quiz 1\t18\t20\nQuiz 2\t9\t10";
    const b = "Quiz 2\t9\t10\nQuiz 3\t7\t10\nQuiz 3\t7\t10";
    expect(mergePictureTexts([a, b])).toBe("Quiz 1\t18\t20\nQuiz 2\t9\t10\nQuiz 3\t7\t10\nQuiz 3\t7\t10");
  });
});
