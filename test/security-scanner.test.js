import test from "node:test";
import assert from "node:assert/strict";
import { scanPageSource } from "../src/core/security-scanner.js";

test("reports an HTTPS page without common risky patterns as clear, not guaranteed safe", () => {
  const report = scanPageSource("<html><body><h1>Hello</h1></body></html>", "https://example.com/");
  assert.equal(report.status, "clear");
  assert.deepEqual(report.findings, []);
});

test("warns about an unencrypted page", () => {
  const report = scanPageSource("<p>Hello</p>", "http://example.com/");
  assert.ok(report.findings.some((item) => item.code === "insecure-connection"));
});

test("flags password forms that submit over plain HTTP", () => {
  const html = '<form action="http://collect.example/login"><input type="password"></form>';
  const report = scanPageSource(html, "https://example.com/");
  assert.ok(report.findings.some((item) => item.code === "password-form-insecure"));
  assert.equal(report.status, "danger");
});

test("flags obfuscated script patterns but treats cross-origin scripts as warnings", () => {
  const html = '<script src="https://cdn.example/app.js"></script>' +
    '<script>eval(atob("Y29kZQ=="));</script>';
  const report = scanPageSource(html, "https://example.com/");
  assert.ok(report.findings.some((item) => item.code === "external-script"));
  assert.ok(report.findings.some((item) => item.code === "obfuscated-script"));
  assert.equal(report.status, "danger");
});

test("warns about known-brand lookalikes and embedded active content", () => {
  const html = "<iframe src='https://other.example'></iframe>";
  const report = scanPageSource(html, "https://youtube-login.example/");
  assert.ok(report.findings.some((item) => item.code === "lookalike-domain"));
  assert.ok(report.findings.some((item) => item.code === "embedded-active-content"));
});

test("marks large source documents as partially scanned", () => {
  const report = scanPageSource("x".repeat(2 * 1024 * 1024 + 1), "https://example.com/");
  assert.equal(report.truncated, true);
  assert.ok(report.findings.some((item) => item.code === "scan-truncated"));
});

test("URL-only preflight still flags known-brand lookalikes", () => {
  const report = scanPageSource("", "https://youtube-login.example/");
  assert.equal(report.status, "danger");
  assert.ok(report.findings.some((item) => item.code === "lookalike-domain"));
});

test("URL-only scan does not claim a normal domain is clean", () => {
  const report = scanPageSource("", "https://example.com/");
  assert.equal(report.status, "unknown");
});

test("invalid addresses return an unknown scan status", () => {
  assert.equal(scanPageSource("<p>x</p>", "not a url").status, "unknown");
});
