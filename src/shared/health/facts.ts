import fs from "node:fs";
import path from "node:path";
import { listBackups } from "@/features/data/lib/backup";
import { offsiteConfig, readOffsiteStatus } from "@/features/data/lib/offsite";
import { defaultDbPath } from "@/shared/db/connection";
import { emailConfig } from "@/shared/email/config";
import type { ServerFacts } from "./status";

/** What the server itself can tell us: newest backup, free disk, whether email is set up. Never throws. */
export function readServerFacts(env: Record<string, string | undefined> = process.env): ServerFacts {
  const dataDir = path.dirname(defaultDbPath());
  const newest = listBackups(path.join(dataDir, "backups"))[0];
  let diskFree: number | null = null;
  try {
    const s = fs.statfsSync(dataDir);
    diskFree = s.blocks > 0 ? s.bavail / s.blocks : null;
  } catch {
    // Unknown on this system.
  }
  const status = offsiteConfig(env) ? readOffsiteStatus(path.join(dataDir, "backups")) : undefined;
  return {
    offsite:
      status === undefined
        ? null
        : {
            lastOkDay: status?.ok ? status.at.slice(0, 10) : null,
            failure: status && !status.ok ? status.detail : null,
          },
    newestBackup: newest ? newest.slice(4, 14) : null,
    diskFree,
    emailConfigured: !!emailConfig(env).apiKey,
    production: env.NODE_ENV === "production",
  };
}
