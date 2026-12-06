import { describe, expect, it } from "vitest";
import { canonicalRedirect } from "./canonical-host";

const env = {
  APP_URL: "https://studentsuccessadvisor.com",
  REDIRECT_FROM_HOSTS: "ssadvisor.fly.dev, www.studentsuccessadvisor.com",
};

describe("canonicalRedirect", () => {
  it("sends the old and www addresses to the public one, keeping the path and query", () => {
    expect(canonicalRedirect("ssadvisor.fly.dev", "/verify", "?token=abc", env)).toBe(
      "https://studentsuccessadvisor.com/verify?token=abc",
    );
    expect(canonicalRedirect("WWW.studentsuccessadvisor.com", "/", "", env)).toBe("https://studentsuccessadvisor.com/");
  });

  it("leaves the public address, other hosts and the health check alone", () => {
    expect(canonicalRedirect("studentsuccessadvisor.com", "/", "", env)).toBeNull();
    expect(canonicalRedirect("172.19.0.2:8080", "/healthz", "", env)).toBeNull();
    expect(canonicalRedirect("ssadvisor.fly.dev", "/healthz", "", env)).toBeNull();
    expect(canonicalRedirect("localhost:3000", "/", "", env)).toBeNull();
    expect(canonicalRedirect(null, "/", "", env)).toBeNull();
  });

  it("does nothing unless both settings are there, and never loops or downgrades", () => {
    expect(canonicalRedirect("ssadvisor.fly.dev", "/", "", { APP_URL: env.APP_URL })).toBeNull();
    expect(canonicalRedirect("ssadvisor.fly.dev", "/", "", { REDIRECT_FROM_HOSTS: "ssadvisor.fly.dev" })).toBeNull();
    expect(
      canonicalRedirect("ssadvisor.fly.dev", "/", "", {
        APP_URL: "https://ssadvisor.fly.dev",
        REDIRECT_FROM_HOSTS: "ssadvisor.fly.dev",
      }),
    ).toBeNull();
    expect(
      canonicalRedirect("ssadvisor.fly.dev", "/", "", {
        APP_URL: "http://x.test",
        REDIRECT_FROM_HOSTS: "ssadvisor.fly.dev",
      }),
    ).toBeNull();
  });
});
