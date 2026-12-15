import "server-only";
import { db } from "@/shared/db/client";
import { serverEnv } from "@/shared/lib/env";
import { readCanvasConnection } from "@/shared/integrations/canvas-store";
import { isSetupOwner } from "@/shared/integrations/owner";
import { getSecretKey } from "@/shared/secrets/key";
import { connectionInfo } from "@/shared/institution/connections";
import { institutionOfStudent } from "@/shared/institution/institutions";
import { hostOf } from "./paste";
import { platformOf, type PlatformId } from "./platforms";
import type { CanvasConfig } from "./sync";

/** Where the values in use come from. */
export type CanvasConfigSource = "settings" | "env" | "none";

/**
 * The Canvas connection to use for a student: what they saved in Settings → School site. Before anyone has
 * saved one, the first account (the person who set the app up) falls back to CANVAS_* in .env.local, so
 * an existing setup keeps working; other accounts never see those values.
 */
export function resolveCanvasConfig(studentId: string): { config: CanvasConfig; source: CanvasConfigSource } {
  const saved = readCanvasConnection(db, studentId, getSecretKey());
  if (saved) {
    return {
      config: {
        baseUrl: saved.baseUrl ?? undefined,
        token: saved.token ?? undefined,
        icsUrl: saved.icsUrl ?? undefined,
        platform: platformOf(saved.platform),
      },
      source: "settings",
    };
  }
  if (isSetupOwner(studentId)) {
    const env = serverEnv();
    if (env.canvasBaseUrl || env.canvasToken || env.canvasIcsUrl) {
      return {
        config: { baseUrl: env.canvasBaseUrl, token: env.canvasToken, icsUrl: env.canvasIcsUrl },
        source: "env",
      };
    }
  }
  // A student covered by a school starts with the school's Canvas site filled in (they still add their own token).
  const school = institutionOfStudent(db, studentId);
  const institutionSite = school ? connectionInfo(db, school.id, "canvas")?.config.baseUrl : undefined;
  return { config: typeof institutionSite === "string" ? { baseUrl: institutionSite } : {}, source: "none" };
}

/** Safe for the browser: which pieces are set and the Canvas host, never a link or a token. */
export interface CanvasConnectionStatus {
  source: CanvasConfigSource;
  platform: PlatformId;
  siteHost: string | null;
  tokenSet: boolean;
  feedSet: boolean;
  feedHost: string | null;
}

export function canvasConnectionStatus(studentId: string): CanvasConnectionStatus {
  const { config, source } = resolveCanvasConfig(studentId);
  return {
    source,
    platform: platformOf(config.platform),
    siteHost: config.baseUrl ? hostOf(config.baseUrl) || null : null,
    tokenSet: !!config.token,
    feedSet: !!config.icsUrl,
    feedHost: config.icsUrl ? hostOf(config.icsUrl) || null : null,
  };
}
