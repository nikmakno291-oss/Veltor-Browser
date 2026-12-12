import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { fetchPage, normalizePageRequest } = require("../desktop/page-fetch.cjs");

test("page request validation accepts HTTP(S) and rejects unsafe schemes and credentials", () => {
  assert.equal(normalizePageRequest("https://example.com/", 1024).url, "https://example.com/");
  assert.equal(normalizePageRequest("http://localhost:8080/", 1024).url, "http://localhost:8080/");
  assert.throws(() => normalizePageRequest("file:///etc/passwd", 1024), /Only HTTP and HTTPS/);
  assert.throws(() => normalizePageRequest("data:text/html,hello", 1024), /Only HTTP and HTTPS/);
  assert.throws(() => normalizePageRequest("https://user:pass@example.com/", 1024), /Only HTTP and HTTPS/);
  assert.throws(() => normalizePageRequest("https://example.com/", 20 * 1024 * 1024 + 1), /size limit/);
  assert.throws(() => normalizePageRequest("https://example.com/", 0), /size limit/);
});

test("desktop network follows safe relative redirects and preserves the final URL", async () => {
  const calls = [];
  const fakeNet = {
    async fetch(url, options) {
      calls.push({ url, options });
      if (url === "https://example.com/start") {
        return new Response(null, { status: 302, headers: { location: "/final" } });
      }
      return new Response("<html>ok</html>", {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8" }
      });
    }
  };

  const result = await fetchPage(fakeNet, "https://example.com/start", 1024);
  assert.equal(result.url, "https://example.com/final");
  assert.equal(result.text, "<html>ok</html>");
  assert.equal(calls.length, 2);
  assert.equal(calls[0].options.redirect, "manual");
  assert.equal(calls[0].options.credentials, "omit");
});

test("desktop network rejects oversized redirect destinations", async () => {
  const fakeNet = {
    async fetch() {
      return new Response(null, {
        status: 302,
        headers: { location: "/" + "x".repeat(3000) }
      });
    }
  };
  await assert.rejects(
    fetchPage(fakeNet, "https://example.com/", 1024),
    /oversized redirect address/
  );
});

test("desktop network rejects redirects to unsupported schemes", async () => {
  const fakeNet = {
    async fetch() {
      return new Response(null, {
        status: 302,
        headers: { location: "file:///private/secret" }
      });
    }
  };
  await assert.rejects(
    fetchPage(fakeNet, "https://example.com/", 1024),
    /unsupported address/
  );
});

test("desktop network enforces the redirect limit", async () => {
  let count = 0;
  const fakeNet = {
    async fetch() {
      count += 1;
      return new Response(null, {
        status: 302,
        headers: { location: "/next" }
      });
    }
  };
  await assert.rejects(
    fetchPage(fakeNet, "https://example.com/", 1024),
    /redirect limit/
  );
  assert.equal(count, 11);
});

test("desktop network enforces body size even when content-length is missing", async () => {
  const fakeNet = {
    async fetch() {
      return new Response("0123456789", {
        status: 200,
        headers: { "content-type": "text/plain" }
      });
    }
  };
  await assert.rejects(
    fetchPage(fakeNet, "https://example.com/", 4),
    /exceeds the selected memory limit/
  );
});

test("desktop network rejects declared oversized responses before reading the body", async () => {
  const fakeNet = {
    async fetch() {
      return new Response("x", {
        status: 200,
        headers: {
          "content-type": "text/plain",
          "content-length": "2048"
        }
      });
    }
  };
  await assert.rejects(
    fetchPage(fakeNet, "https://example.com/", 1024),
    /exceeds the selected memory limit/
  );
});

test("desktop network decodes non-UTF-8 pages using the declared charset", async () => {
  const fakeNet = {
    async fetch() {
      return new Response(new Uint8Array([0xcf, 0xf0, 0xe8, 0xe2, 0xe5, 0xf2]), {
        status: 200,
        headers: { "content-type": "text/plain; charset=windows-1251" }
      });
    }
  };
  const result = await fetchPage(fakeNet, "https://example.com/", 1024);
  assert.equal(result.text, "Привет");
});

test("desktop network falls back to UTF-8 for an unsupported declared charset", async () => {
  const fakeNet = {
    async fetch() {
      return new Response("Hello", {
        status: 200,
        headers: { "content-type": "text/plain; charset=unsupported-label" }
      });
    }
  };
  const result = await fetchPage(fakeNet, "https://example.com/", 1024);
  assert.equal(result.text, "Hello");
});

test("desktop network does not mistake a non-HTML MIME type containing text/html in a parameter", async () => {
  const fakeNet = {
    async fetch() {
      return new Response("<html>not actually HTML</html>", {
        status: 200,
        headers: { "content-type": "application/octet-stream; name=text/html" }
      });
    }
  };
  const result = await fetchPage(fakeNet, "https://example.com/file", 1024);
  assert.equal(result.contentType, "application/octet-stream; name=text/html");
  assert.equal(result.text, "");
});
