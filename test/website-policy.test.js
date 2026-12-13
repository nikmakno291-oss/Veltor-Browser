"use strict";

import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { normalizeWebsiteUrl } = require("../desktop/website-policy.cjs");

test("accepts ordinary HTTP and HTTPS website addresses", () => {
  assert.equal(normalizeWebsiteUrl("https://example.com/path?q=1"), "https://example.com/path?q=1");
  assert.equal(normalizeWebsiteUrl("http://localhost:3000/"), "http://localhost:3000/");
});

test("rejects unsafe or unsupported protocols", () => {
  assert.equal(normalizeWebsiteUrl("javascript:alert(1)"), null);
  assert.equal(normalizeWebsiteUrl("file:///C:/Windows/win.ini"), null);
  assert.equal(normalizeWebsiteUrl("ftp://example.com"), null);
  assert.equal(normalizeWebsiteUrl("mailto:test@example.com"), null);
});

test("rejects credentials, malformed addresses and oversized input", () => {
  assert.equal(normalizeWebsiteUrl("https://user:pass@example.com"), null);
  assert.equal(normalizeWebsiteUrl("not a URL"), null);
  assert.equal(normalizeWebsiteUrl("https://" + "a".repeat(2048) + ".com"), null);
  assert.equal(normalizeWebsiteUrl(null), null);
});
