import { describe, expect, it } from "vitest";
import { sniffImage } from "./grades-image";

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
