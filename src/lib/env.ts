/**
 * Server-side environment. Secrets are read here and nowhere else; only
 * booleans and the Canvas host ever leave this module for the UI.
 */

import "server-only";

function read(name: string): string | undefined {
  const v = process.env[name]?.trim();
  return v ? v : undefined;
}

function urlStatus(value: string | undefined): "missing" | "invalid" | "ok" {
  if (!value) return "missing";
  try {
    const u = new URL(value);
    return u.protocol === "https:" || u.protocol === "http:" ? "ok" : "invalid";
  } catch {
    return "invalid";
  }
}

export function serverEnv() {
  return {
    anthropicApiKey: read("ANTHROPIC_API_KEY"),
    anthropicModel: read("ANTHROPIC_MODEL") ?? "claude-sonnet-5-5",
    canvasBaseUrl: read("CANVAS_BASE_URL"),
    canvasToken: read("CANVAS_TOKEN"),
    canvasIcsUrl: read("CANVAS_ICS_URL"),
  };
}

export type IntegrationState = "missing" | "invalid" | "ok";

/** Safe to send to the browser: no secret values. */
export interface IntegrationStatus {
  canvasBaseUrl: IntegrationState;
  canvasHost: string | null;
  canvasToken: IntegrationState;
  icsFeed: IntegrationState;
  anthropicKey: IntegrationState;
  anthropicModel: string;
}

export function integrationStatus(): IntegrationStatus {
  const env = serverEnv();
  const base = urlStatus(env.canvasBaseUrl);
  return {
    canvasBaseUrl: base,
    canvasHost: base === "ok" ? new URL(env.canvasBaseUrl!).host : null,
    canvasToken: env.canvasToken ? "ok" : "missing",
    icsFeed: urlStatus(env.canvasIcsUrl),
    anthropicKey: env.anthropicApiKey ? "ok" : "missing",
    anthropicModel: env.anthropicModel,
  };
}
