import { describe, expect, it } from "vitest";
import { guessSchool } from "./school-guess";

describe("guessSchool", () => {
  it("knows common schools, including department addresses", () => {
    expect(guessSchool("sam@babson.edu")).toBe("Babson College");
    expect(guessSchool("Sam@CS.Babson.edu")).toBe("Babson College");
  });
  it("falls back to the .edu name, and says nothing for webmail or others", () => {
    expect(guessSchool("a@smith.edu")).toBe("Smith");
    expect(guessSchool("a@mit.edu")).toBe("MIT");
    expect(guessSchool("a@gmail.com")).toBeNull();
    expect(guessSchool("a@company.io")).toBeNull();
    expect(guessSchool("nope")).toBeNull();
    expect(guessSchool(null)).toBeNull();
  });
});
