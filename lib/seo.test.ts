import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { FEATURES } from "../config/features.ts";
import { disallowedPaths, PUBLIC_PAGES, sitemapUrls } from "./seo.ts";

const blocked = (path: string) => disallowedPaths().some((rule) => path === rule.replace(/\/$/, "") || path.startsWith(rule));

describe("robots disallow list", () => {
  it("blocks every public share link and print view", () => {
    for (const path of ["/i/abc", "/q/abc", "/r/abc", "/cn/abc", "/print/abc", "/print/receipt/abc", "/print/statement/abc"]) {
      assert.ok(blocked(path), `${path} should be disallowed`);
    }
  });

  it("blocks the API, auth callback and signed-in app routes", () => {
    for (const path of ["/api/invoices", "/auth/callback", "/dashboard", "/invoices/123", "/clients", "/create", "/coming-soon/team"]) {
      assert.ok(blocked(path), `${path} should be disallowed`);
    }
  });

  it("blocks every sidebar feature route except public pages", () => {
    for (const feature of Object.values(FEATURES)) {
      if (!("path" in feature) || !feature.path) continue;
      const isPublic = (PUBLIC_PAGES as readonly string[]).includes(feature.path);
      assert.equal(blocked(feature.path), !isPublic, feature.path);
    }
  });

  it("never blocks a page listed in the sitemap", () => {
    for (const path of PUBLIC_PAGES) {
      assert.ok(!blocked(path), `${path} is public`);
    }
  });
});

describe("sitemapUrls", () => {
  it("lists the public pages as absolute URLs without a double slash", () => {
    assert.deepEqual(sitemapUrls("https://prettybills.app/"), [
      "https://prettybills.app",
      "https://prettybills.app/templates",
      "https://prettybills.app/pricing",
      "https://prettybills.app/developers",
      "https://prettybills.app/help",
    ]);
  });
});
