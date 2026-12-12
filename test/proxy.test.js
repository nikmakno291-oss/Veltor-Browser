import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { normalizeProxyServer } = require("../desktop/proxy-config.cjs");

test("accepts supported proxy schemes with explicit ports", () => {
  assert.equal(normalizeProxyServer("http://127.0.0.1:8080"), "http://127.0.0.1:8080");
  assert.equal(normalizeProxyServer("socks5://localhost:9050"), "socks5://localhost:9050");
});

test("rejects unsupported and malformed proxy addresses", () => {
  assert.throws(() => normalizeProxyServer("ftp://localhost:21"));
  assert.throws(() => normalizeProxyServer("http://localhost"));
  assert.throws(() => normalizeProxyServer("http://user:pass@localhost:8080"));
  assert.throws(() => normalizeProxyServer("http://localhost:8080/private"));
});
