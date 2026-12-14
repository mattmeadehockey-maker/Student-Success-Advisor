import { describe, expect, it } from "vitest";
import { openDb } from "@/shared/db/connection";
import { createAccount } from "@/shared/auth/accounts";
import { checkPilotRequest, pilotRecipients } from "./request";

const good = {
  name: " Dana  Lee ",
  organization: "Babson College",
  role: "Director",
  email: "Dana@Babson.edu",
  message: "Hi\r\nthere",
};

describe("checkPilotRequest", () => {
  it("accepts a complete request and tidies it", () => {
    expect(checkPilotRequest(good)).toEqual({
      ok: true,
      request: {
        name: "Dana Lee",
        organization: "Babson College",
        role: "Director",
        email: "dana@babson.edu",
        message: "Hi\nthere",
      },
    });
  });

  it("needs a name, a school and a real-looking email", () => {
    expect(checkPilotRequest({ ...good, name: " " })).toMatchObject({ ok: false, field: "name" });
    expect(checkPilotRequest({ ...good, organization: "" })).toMatchObject({ ok: false, field: "organization" });
    for (const email of ["", "nope", "a@b", "a b@c.com", "a@b.com, c@d.com"])
      expect(checkPilotRequest({ ...good, email })).toMatchObject({ ok: false, field: "email" });
  });

  it("ignores non-text fields and caps length", () => {
    const r = checkPilotRequest({ ...good, role: 5, message: "x".repeat(5000) });
    expect(r.ok && r.request.role).toBe("");
    expect(r.ok && r.request.message.length).toBe(2000);
  });
});

describe("pilotRecipients", () => {
  it("lists admin accounts only", () => {
    const db = openDb(":memory:");
    createAccount(db, { username: "boss", email: "boss@example.com", passwordHash: "x" });
    createAccount(db, { username: "other", email: "other@example.com", passwordHash: "x" });
    expect(pilotRecipients(db)).toEqual(["boss@example.com"]);
  });
});
