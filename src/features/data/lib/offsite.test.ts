import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  decryptBackup,
  encryptBackup,
  extractArchive,
  objectName,
  offsiteConfig,
  offsiteDue,
  packArchive,
  pushOffsite,
  readOffsiteStatus,
  signRequest,
  unpackArchive,
  writeOffsiteStatus,
  type FetchFn,
  type OffsiteConfig,
} from "./offsite";

let dir: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "offsite-"));
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

describe("signing", () => {
  it("matches Amazon's published Signature V4 example", () => {
    const { signature } = signRequest({
      method: "GET",
      url: new URL("https://examplebucket.s3.amazonaws.com/test.txt"),
      headers: { range: "bytes=0-9" },
      payloadHash: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      accessKeyId: "AKIAIOSFODNN7EXAMPLE",
      secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
      region: "us-east-1",
      now: new Date("2013-05-24T00:00:00Z"),
    });
    expect(signature).toBe("f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41");
  });
});

describe("encryption and archive", () => {
  it("round-trips, and a wrong key or a changed byte is refused", () => {
    const data = Buffer.from("grades and syllabi");
    const sealed = encryptBackup(data, "correct horse");
    expect(sealed.includes(data)).toBe(false);
    expect(decryptBackup(sealed, "correct horse").equals(data)).toBe(true);
    expect(() => decryptBackup(sealed, "wrong")).toThrow(/wrong|damaged/);
    sealed[sealed.length - 20] ^= 1;
    expect(() => decryptBackup(sealed, "correct horse")).toThrow();
    expect(() => decryptBackup(Buffer.from("hello world, not a backup at all"), "k")).toThrow(/not an encrypted/);
  });

  it("packs and unpacks files, and won't extract outside the folder", () => {
    const files = [
      { name: "app.db", data: Buffer.from([0, 1, 2, 10, 255]) },
      { name: "uploads/s1/a.pdf", data: Buffer.from("pdf") },
    ];
    const back = unpackArchive(packArchive(files));
    expect(back.map((f) => f.name)).toEqual(["app.db", "uploads/s1/a.pdf"]);
    expect(back[0].data.equals(files[0].data)).toBe(true);
    const written = extractArchive(back, path.join(dir, "out"));
    expect(fs.readFileSync(written[1], "utf8")).toBe("pdf");
    expect(() => extractArchive([{ name: "../evil", data: Buffer.from("x") }], path.join(dir, "out"))).toThrow();
  });
});

describe("config", () => {
  it("is null unless everything needed is set", () => {
    expect(offsiteConfig({})).toBeNull();
    const env = {
      OFFSITE_ENDPOINT: "https://x.example/",
      OFFSITE_BUCKET: "b",
      OFFSITE_ACCESS_KEY_ID: "id",
      OFFSITE_SECRET_ACCESS_KEY: "s",
      BACKUP_KEY: "k",
    };
    expect(offsiteConfig(env)).toMatchObject({ endpoint: "https://x.example", region: "auto" });
    expect(offsiteConfig({ ...env, BACKUP_KEY: "" })).toBeNull();
  });
});

describe("pushOffsite", () => {
  const cfg: OffsiteConfig = {
    endpoint: "https://store.example",
    bucket: "bkt",
    accessKeyId: "id",
    secretAccessKey: "secret",
    region: "auto",
    backupKey: "key",
  };

  function fake(existing: string[]) {
    const calls: { method: string; url: string; body?: Buffer; auth?: string }[] = [];
    const fetchFn: FetchFn = async (url, init) => {
      calls.push({ method: init.method, url, body: init.body, auth: init.headers.authorization });
      const text =
        init.method === "GET"
          ? `<ListBucketResult><IsTruncated>false</IsTruncated>${existing.map((k) => `<Contents><Key>${k}</Key></Contents>`).join("")}</ListBucketResult>`
          : "";
      return { ok: true, status: 200, text: async () => text };
    };
    return { calls, fetchFn };
  }

  it("uploads an encrypted archive of the database and uploads, then trims to the newest 30", async () => {
    fs.mkdirSync(path.join(dir, "uploads", "s1"), { recursive: true });
    fs.writeFileSync(path.join(dir, "uploads", "s1", "a.pdf"), "pdf");
    fs.writeFileSync(path.join(dir, "app-2026-12-09.db"), "DBBYTES");
    const now = new Date("2026-12-09T08:00:00Z");
    const old = Array.from({ length: 31 }, (_, i) => `ssa-2026-11-${String(i + 1).padStart(2, "0")}.bin`).filter(
      (k) => k < "ssa-2026-12",
    );
    const { calls, fetchFn } = fake([...old, objectName(now)]);
    const r = await pushOffsite({
      cfg,
      backupFile: path.join(dir, "app-2026-12-09.db"),
      uploadsDir: path.join(dir, "uploads"),
      now,
      fetchFn,
    });

    const put = calls.find((c) => c.method === "PUT")!;
    expect(put.url).toBe("https://store.example/bkt/ssa-2026-12-09.bin");
    expect(put.auth).toMatch(/^AWS4-HMAC-SHA256 Credential=id\//);
    expect(put.body!.includes("DBBYTES")).toBe(false); // encrypted
    const files = unpackArchive(decryptBackup(put.body!, "key"));
    expect(files.map((f) => f.name)).toEqual(["app.db", "uploads/s1/a.pdf"]);
    expect(files[0].data.toString()).toBe("DBBYTES");

    expect(r.deleted).toBe(old.length + 1 - 30);
    expect(calls.filter((c) => c.method === "DELETE")).toHaveLength(r.deleted);
    expect(calls.filter((c) => c.method === "DELETE")[0].url).toContain("ssa-2026-11-01.bin");
  });

  it("surfaces a refused upload as an error", async () => {
    fs.writeFileSync(path.join(dir, "b.db"), "x");
    const fetchFn: FetchFn = async () => ({ ok: false, status: 403, text: async () => "" });
    await expect(
      pushOffsite({ cfg, backupFile: path.join(dir, "b.db"), uploadsDir: path.join(dir, "none"), fetchFn }),
    ).rejects.toThrow(/403/);
  });
});

describe("status file", () => {
  it("is due until today's push succeeds", () => {
    const now = new Date("2026-12-09T12:00:00Z");
    expect(offsiteDue(dir, now)).toBe(true);
    writeOffsiteStatus(dir, { at: now.toISOString(), ok: false, detail: "403" });
    expect(offsiteDue(dir, now)).toBe(true);
    writeOffsiteStatus(dir, { at: now.toISOString(), ok: true, detail: "ok" });
    expect(offsiteDue(dir, now)).toBe(false);
    expect(readOffsiteStatus(dir)?.ok).toBe(true);
    expect(offsiteDue(dir, new Date("2026-12-10T01:00:00Z"))).toBe(true);
  });
});
