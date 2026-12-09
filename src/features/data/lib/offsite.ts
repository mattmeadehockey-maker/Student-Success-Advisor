/**
 * Off-site backups: an encrypted copy of the newest database backup and the uploaded syllabus PDFs, pushed each night
 * to S3-compatible storage (Cloudflare R2, Backblaze B2, AWS). Uses only Node's own crypto and fetch (the request
 * signing is AWS Signature V4, written out here and checked against Amazon's published example), so there is no new
 * package. No Next imports, so the backup tool and tests can use it.
 *
 * What leaves the server is AES-256-GCM ciphertext: the storage provider never sees grades or syllabi. The key is the
 * BACKUP_KEY secret, which must also be kept somewhere that survives the server (a password manager), or the copies
 * can't be opened.
 */

import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scryptSync } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const OFFSITE_KEEP = 30;
const MAGIC = Buffer.from("SSAB1");
const ARCHIVE_MAGIC = "SSAA1\n";

type Env = Record<string, string | undefined>;

export interface OffsiteConfig {
  /** e.g. https://<account>.r2.cloudflarestorage.com */
  endpoint: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
  backupKey: string;
}

/** The settings, or null when off-site backup isn't set up (all of the first five are needed). */
export function offsiteConfig(env: Env = process.env): OffsiteConfig | null {
  const get = (n: string) => env[n]?.trim() || null;
  const endpoint = get("OFFSITE_ENDPOINT");
  const bucket = get("OFFSITE_BUCKET");
  const accessKeyId = get("OFFSITE_ACCESS_KEY_ID");
  const secretAccessKey = get("OFFSITE_SECRET_ACCESS_KEY");
  const backupKey = get("BACKUP_KEY");
  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey || !backupKey) return null;
  return {
    endpoint: endpoint.replace(/\/+$/, ""),
    bucket,
    accessKeyId,
    secretAccessKey,
    region: get("OFFSITE_REGION") ?? "auto",
    backupKey,
  };
}

// ---------------------------------------------------------------------------
// Encryption
// ---------------------------------------------------------------------------

/** MAGIC, salt, iv, ciphertext, auth tag. The key is stretched from BACKUP_KEY with scrypt and a fresh salt. */
export function encryptBackup(plain: Buffer, backupKey: string): Buffer {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", scryptSync(backupKey, salt, 32), iv);
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([MAGIC, salt, iv, body, cipher.getAuthTag()]);
}

/** Throws if the key is wrong or the file was changed. */
export function decryptBackup(data: Buffer, backupKey: string): Buffer {
  if (data.length < MAGIC.length + 16 + 12 + 16 || !data.subarray(0, MAGIC.length).equals(MAGIC))
    throw new Error("This is not an encrypted backup from this site.");
  let o = MAGIC.length;
  const salt = data.subarray(o, (o += 16));
  const iv = data.subarray(o, (o += 12));
  const tag = data.subarray(data.length - 16);
  const body = data.subarray(o, data.length - 16);
  const decipher = createDecipheriv("aes-256-gcm", scryptSync(backupKey, salt, 32), iv);
  decipher.setAuthTag(tag);
  try {
    return Buffer.concat([decipher.update(body), decipher.final()]);
  } catch {
    throw new Error("Couldn't decrypt: the BACKUP_KEY is wrong, or the file is damaged.");
  }
}

// ---------------------------------------------------------------------------
// The archive: the database copy plus every uploaded file
// ---------------------------------------------------------------------------

export interface ArchiveFile {
  name: string;
  data: Buffer;
}

export function packArchive(files: ArchiveFile[]): Buffer {
  const parts: Buffer[] = [Buffer.from(ARCHIVE_MAGIC)];
  for (const f of files) {
    parts.push(Buffer.from(`${JSON.stringify({ name: f.name, size: f.data.length })}\n`), f.data);
  }
  parts.push(Buffer.from("{}\n"));
  return Buffer.concat(parts);
}

export function unpackArchive(buf: Buffer): ArchiveFile[] {
  if (buf.subarray(0, ARCHIVE_MAGIC.length).toString() !== ARCHIVE_MAGIC) throw new Error("Not a backup archive.");
  const files: ArchiveFile[] = [];
  let o = ARCHIVE_MAGIC.length;
  for (;;) {
    const end = buf.indexOf(10, o);
    if (end < 0) throw new Error("The archive is cut short.");
    const head = JSON.parse(buf.subarray(o, end).toString()) as { name?: string; size?: number };
    o = end + 1;
    if (!head.name) return files;
    const size = head.size ?? -1;
    if (size < 0 || o + size > buf.length) throw new Error("The archive is cut short.");
    files.push({ name: head.name, data: buf.subarray(o, o + size) });
    o += size;
  }
}

function listUploads(dir: string, rel = ""): string[] {
  if (!fs.existsSync(path.join(dir, rel))) return [];
  return fs.readdirSync(path.join(dir, rel), { withFileTypes: true }).flatMap((e) => {
    const r = rel ? `${rel}/${e.name}` : e.name;
    return e.isDirectory() ? listUploads(dir, r) : [r];
  });
}

/** The database copy as `app.db` and each upload as `uploads/<path>`. */
export function readArchiveFiles(backupFile: string, uploadsDir: string): ArchiveFile[] {
  const files: ArchiveFile[] = [{ name: "app.db", data: fs.readFileSync(backupFile) }];
  for (const rel of listUploads(uploadsDir))
    files.push({ name: `uploads/${rel}`, data: fs.readFileSync(path.join(uploadsDir, rel)) });
  return files;
}

/** Writes an unpacked archive under `outDir`, refusing any name that would land outside it. */
export function extractArchive(files: ArchiveFile[], outDir: string): string[] {
  const root = path.resolve(outDir);
  return files.map((f) => {
    const target = path.resolve(root, f.name);
    if (!target.startsWith(root + path.sep)) throw new Error(`Refusing to write outside the folder: ${f.name}`);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, f.data);
    return target;
  });
}

// ---------------------------------------------------------------------------
// AWS Signature V4 and a tiny S3 client
// ---------------------------------------------------------------------------

const sha256 = (d: string | Buffer) => createHash("sha256").update(d).digest("hex");
const hmac = (key: string | Buffer, d: string) => createHmac("sha256", key).update(d).digest();
const enc = (s: string) =>
  encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

export interface SignInput {
  method: string;
  url: URL;
  /** Extra headers to sign (lowercase names). host, x-amz-date and x-amz-content-sha256 are added. */
  headers?: Record<string, string>;
  payloadHash: string;
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
  service?: string;
  now: Date;
}

export function signRequest(i: SignInput): { headers: Record<string, string>; signature: string } {
  const amzDate = i.now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const day = amzDate.slice(0, 8);
  const service = i.service ?? "s3";
  const headers: Record<string, string> = {
    ...i.headers,
    host: i.url.host,
    "x-amz-content-sha256": i.payloadHash,
    "x-amz-date": amzDate,
  };
  const names = Object.keys(headers).sort();
  const canonicalHeaders = names.map((n) => `${n}:${headers[n].trim()}\n`).join("");
  const signedHeaders = names.join(";");
  const query = [...i.url.searchParams.entries()]
    .map(([k, v]) => [enc(k), enc(v)] as const)
    .sort((a, b) => (a[0] === b[0] ? (a[1] < b[1] ? -1 : 1) : a[0] < b[0] ? -1 : 1))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
  const path = i.url.pathname
    .split("/")
    .map((s) => enc(decodeURIComponent(s)))
    .join("/");
  const canonical = [i.method, path, query, canonicalHeaders, signedHeaders, i.payloadHash].join("\n");
  const scope = `${day}/${i.region}/${service}/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256(canonical)].join("\n");
  const kSigning = hmac(hmac(hmac(hmac(`AWS4${i.secretAccessKey}`, day), i.region), service), "aws4_request");
  const signature = createHmac("sha256", kSigning).update(toSign).digest("hex");
  headers.authorization = `AWS4-HMAC-SHA256 Credential=${i.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
  return { headers, signature };
}

export type FetchFn = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: Buffer },
) => Promise<{
  ok: boolean;
  status: number;
  text(): Promise<string>;
}>;

const realFetch: FetchFn = (url, init) =>
  fetch(url, {
    ...init,
    body: init.body ? new Uint8Array(init.body) : undefined,
    redirect: "error",
    signal: AbortSignal.timeout(120_000),
  });

async function s3(
  cfg: OffsiteConfig,
  fetchFn: FetchFn,
  now: Date,
  method: string,
  key: string,
  query: Record<string, string> = {},
  body?: Buffer,
) {
  const url = new URL(`${cfg.endpoint}/${enc(cfg.bucket)}${key ? `/${key.split("/").map(enc).join("/")}` : ""}`);
  for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
  const { headers } = signRequest({
    method,
    url,
    payloadHash: sha256(body ?? ""),
    accessKeyId: cfg.accessKeyId,
    secretAccessKey: cfg.secretAccessKey,
    region: cfg.region,
    now,
  });
  const res = await fetchFn(url.toString(), { method, headers, body });
  if (!res.ok) throw new Error(`The storage service answered ${res.status} to ${method}.`);
  return res.text();
}

export const objectName = (now: Date) => `ssa-${now.toISOString().slice(0, 10)}.bin`;

async function listKeys(cfg: OffsiteConfig, fetchFn: FetchFn, now: Date): Promise<string[]> {
  const keys: string[] = [];
  let token: string | null = null;
  do {
    const query: Record<string, string> = { "list-type": "2", prefix: "ssa-" };
    if (token) query["continuation-token"] = token;
    const xml = await s3(cfg, fetchFn, now, "GET", "", query);
    for (const m of xml.matchAll(/<Key>([^<]+)<\/Key>/g)) keys.push(m[1]);
    token = /<IsTruncated>true<\/IsTruncated>/.test(xml)
      ? (/<NextContinuationToken>([^<]+)</.exec(xml)?.[1] ?? null)
      : null;
  } while (token);
  return keys.filter((k) => /^ssa-\d{4}-\d{2}-\d{2}\.bin$/.test(k)).sort();
}

export interface OffsiteResult {
  key: string;
  bytes: number;
  deleted: number;
}

/** Encrypts the backup and uploads, then deletes all but the newest `keep` copies. Throws with a plain message. */
export async function pushOffsite(opts: {
  cfg: OffsiteConfig;
  backupFile: string;
  uploadsDir: string;
  now?: Date;
  keep?: number;
  fetchFn?: FetchFn;
}): Promise<OffsiteResult> {
  const now = opts.now ?? new Date();
  const fetchFn = opts.fetchFn ?? realFetch;
  const body = encryptBackup(packArchive(readArchiveFiles(opts.backupFile, opts.uploadsDir)), opts.cfg.backupKey);
  const key = objectName(now);
  await s3(opts.cfg, fetchFn, now, "PUT", key, {}, body);
  const keys = await listKeys(opts.cfg, fetchFn, now);
  const old = keys.slice(0, Math.max(0, keys.length - Math.max(opts.keep ?? OFFSITE_KEEP, 1)));
  for (const k of old) await s3(opts.cfg, fetchFn, now, "DELETE", k);
  return { key, bytes: body.length, deleted: old.length };
}

// ---------------------------------------------------------------------------
// Status file, read by the Admin page
// ---------------------------------------------------------------------------

export interface OffsiteStatus {
  at: string;
  ok: boolean;
  detail: string;
}

export const offsiteStatusFile = (backupsDir: string) => path.join(backupsDir, "offsite-status.json");

export function writeOffsiteStatus(backupsDir: string, s: OffsiteStatus): void {
  fs.mkdirSync(backupsDir, { recursive: true });
  fs.writeFileSync(offsiteStatusFile(backupsDir), JSON.stringify(s));
}

export function readOffsiteStatus(backupsDir: string): OffsiteStatus | null {
  try {
    const s = JSON.parse(fs.readFileSync(offsiteStatusFile(backupsDir), "utf8")) as OffsiteStatus;
    return typeof s.at === "string" && typeof s.ok === "boolean" ? s : null;
  } catch {
    return null;
  }
}

/** True when today's copy has not been pushed successfully yet. */
export function offsiteDue(backupsDir: string, now: Date = new Date()): boolean {
  const s = readOffsiteStatus(backupsDir);
  return !(s && s.ok && s.at.slice(0, 10) === now.toISOString().slice(0, 10));
}
