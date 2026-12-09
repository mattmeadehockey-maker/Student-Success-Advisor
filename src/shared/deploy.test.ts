import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { signedOutRoute } from "./lib/signed-out-route";

const root = path.resolve(__dirname, "../..");
const read = (f: string) => fs.readFileSync(path.join(root, f), "utf8");
const CR = String.fromCharCode(13);

describe("deployment files agree with each other", () => {
  const fly = read("fly.toml");
  const entrypoint = read("deploy/docker-entrypoint.sh");
  const dockerfile = read("Dockerfile");

  it("runs exactly one always-on machine", () => {
    expect(fly).toContain('auto_stop_machines = "off"');
    expect(fly).toContain("min_machines_running = 1");
    expect(fly).toContain('strategy = "immediate"');
  });

  it("serves on the port the entrypoint starts Next on", () => {
    expect(fly).toContain("internal_port = 8080");
    expect(entrypoint).toContain("-p 8080");
    expect(dockerfile).toContain("EXPOSE 8080");
    expect(fly).toContain("force_https = true");
  });

  it("mounts the volume where the app keeps its database, uploads and backups", () => {
    expect(fly).toContain('destination = "/app/data"');
    expect(entrypoint).toContain("/app/data");
    expect(dockerfile).toContain("WORKDIR /app"); // data/ is relative to the working folder
  });

  it("health-checks a path the sign-in redirect leaves open", () => {
    expect(fly).toContain('path = "/healthz"');
    expect(signedOutRoute("/healthz")).toEqual({ kind: "allow" });
    expect(fs.existsSync(path.join(root, "src/app/healthz/route.ts"))).toBe(true);
  });

  it("tells the app which proxy to trust, opens sign-up, and links emails to the real site", () => {
    expect(fly).toContain('TRUST_PROXY = "fly"');
    expect(fly).toContain('ALLOW_SIGNUPS = "open"');
    expect(fly).toMatch(/^\s*APP_URL = "https:\/\//m);
    // The Resend key is a secret, never a setting in this file.
    expect(fly).not.toMatch(/^\s*RESEND_API_KEY\s*=/m);
  });

  it("holds no secrets", () => {
    for (const [name, text] of [
      ["fly.toml", fly],
      ["Dockerfile", dockerfile],
      ["entrypoint", entrypoint],
    ])
      for (const bad of ["APP_ENCRYPTION_KEY", "ANTHROPIC_API_KEY", "CANVAS_TOKEN", "sk-ant"])
        expect(text, `${name} mentions ${bad}`).not.toContain(bad);
  });

  it("keeps secrets and local data out of the image", () => {
    const ignore = read(".dockerignore")
      .split("\n")
      .map((l) => l.trim());
    for (const entry of [".env", ".env.*", "data", ".git", "node_modules"]) expect(ignore).toContain(entry);
  });

  it("drops to an unprivileged user before running the app", () => {
    expect(entrypoint).toContain("setpriv --reuid=node");
    expect(entrypoint).toContain("exec setpriv"); // the app is PID 1's replacement, so it gets Fly's stop signal
  });

  it("installs without running package install scripts, and runs the backup loop beside the app", () => {
    expect(dockerfile).toContain("npm ci --ignore-scripts");
    expect(entrypoint).toContain("backup-cli.ts --loop");
  });

  it("only runs scripts that exist (a moved file would quietly stop the backups)", () => {
    const scripts = [...entrypoint.matchAll(/tsx\s+(\S+\.ts)/g)].map((m) => m[1]);
    expect(scripts.length).toBeGreaterThan(0);
    for (const f of scripts) expect(fs.existsSync(path.join(root, f)), f).toBe(true);
    const pkg = JSON.parse(read("package.json")).scripts as Record<string, string>;
    for (const [name, cmd] of Object.entries(pkg)) {
      const file = /^tsx\s+(\S+\.ts)/.exec(cmd)?.[1];
      if (file) expect(fs.existsSync(path.join(root, file)), `${name}: ${file}`).toBe(true);
    }
  });

  it("keeps shell scripts on LF line endings, which the container needs", () => {
    for (const f of ["deploy/docker-entrypoint.sh", "deploy/restore-pending.sh"])
      expect(read(f).includes(CR), `${f} has CRLF line endings`).toBe(false);
    expect(read(".gitattributes")).toContain("*.sh text eol=lf");
  });

  it("has the command-line tools the runbook tells you to run", () => {
    const scripts = JSON.parse(read("package.json")).scripts as Record<string, string>;
    for (const name of ["invite", "account:reset", "backup", "admin"]) expect(scripts[name], name).toBeTruthy();
    // They run through tsx on the server, so it must be a runtime dependency, not a dev one.
    expect(JSON.parse(read("package.json")).dependencies.tsx).toBeTruthy();
  });
});
