import test from "node:test";
import assert from "node:assert/strict";
import {
  resolveOfficialSite,
  findOfficialSiteByHost,
  detectLookalikeDomain,
  isPunycodeHostname
} from "../src/core/official-sites.js";

test("resolves exact English and Russian aliases to canonical HTTPS domains", () => {
  assert.deepEqual(resolveOfficialSite("YouTube"), {
    name: "YouTube", domain: "youtube.com", url: "https://youtube.com/"
  });
  assert.equal(resolveOfficialSite("официальный сайт ВК").url, "https://vk.com/");
  assert.equal(resolveOfficialSite("GitHub").domain, "github.com");
});

test("does not guess the official domain for unknown or broad queries", () => {
  assert.equal(resolveOfficialSite("best video platform"), null);
  assert.equal(resolveOfficialSite("youtube login help"), null);
  assert.equal(resolveOfficialSite(""), null);
});

test("recognizes official subdomains but not lookalike domains", () => {
  assert.equal(findOfficialSiteByHost("https://support.google.com").name, "Google");
  assert.equal(findOfficialSiteByHost("youtube.com.attacker.example"), null);
  assert.equal(detectLookalikeDomain("youtube.com.attacker.example").name, "YouTube");
  assert.equal(detectLookalikeDomain("youtube-login.example").name, "YouTube");
  assert.equal(detectLookalikeDomain("youtube.com"), null);
});

test("detects punycode hostnames", () => {
  assert.equal(isPunycodeHostname("xn--e1afmkfd.example"), true);
  assert.equal(isPunycodeHostname("example.com"), false);
});
