/**
 *   npm run offsite-restore -- <downloaded ssa-YYYY-MM-DD.bin> <folder to unpack into>
 *
 * Decrypts an off-site copy with the BACKUP_KEY environment variable and writes `app.db` and `uploads/...` into the
 * folder. Run it on your own computer; the key never needs to be on the server for this. See docs/deploy.md.
 */

import fs from "node:fs";
import { decryptBackup, extractArchive, unpackArchive } from "./offsite";

const [file, out] = process.argv.slice(2);
const key = process.env.BACKUP_KEY;
if (!file || !out || !key) {
  console.error("Usage: BACKUP_KEY=<key> npm run offsite-restore -- <file.bin> <folder>");
  process.exit(1);
}
try {
  const written = extractArchive(unpackArchive(decryptBackup(fs.readFileSync(file), key)), out);
  console.log(`Wrote ${written.length} files into ${out}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : "Couldn't restore that file.");
  process.exit(1);
}
