import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { getSiteUrl } from "./site.ts";

const ENV_KEYS = [
  "NEXT_PUBLIC_SITE_URL",
  "VERCEL_PROJECT_PRODUCTION_URL",
  "VERCEL_ENV",
  "PRETTYBILL_PUBLIC_URL",
] as const;

function clearSiteEnv() {
  for (const key of ENV_KEYS) {
    delete process.env[key];
  }
}

describe("getSiteUrl", () => {
  it("falls back to localhost when nothing is configured", () => {
    clearSiteEnv();
    assert.equal(getSiteUrl(), "http://localhost:3000");
  });

  it("prefers NEXT_PUBLIC_SITE_URL and strips trailing slashes", () => {
    clearSiteEnv();
    process.env.NEXT_PUBLIC_SITE_URL = "https://prettybills.app/";
    assert.equal(getSiteUrl(), "https://prettybills.app");
  });

  it("uses the Vercel production host when no explicit URL is set", () => {
    clearSiteEnv();
    process.env.VERCEL_ENV = "production"; process.env.VERCEL_PROJECT_PRODUCTION_URL =
      "pretty-bills-pro.vercel.app";
    assert.equal(getSiteUrl(), "https://pretty-bills-pro.vercel.app");
  });

  it("keeps PRETTYBILL_PUBLIC_URL as a legacy fallback", () => {
    clearSiteEnv();
    process.env.PRETTYBILL_PUBLIC_URL = "https://prettybill.in";
    assert.equal(getSiteUrl(), "https://prettybill.in");
  });

  it("uses the caller's fallback when nothing is configured", () => {
    clearSiteEnv();
    assert.equal(getSiteUrl("https://example.com"), "https://example.com");
  });
});
