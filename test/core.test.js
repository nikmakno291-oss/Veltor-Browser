import test from "node:test";
import assert from "node:assert/strict";

import { BrowserState, TabState } from "../src/core/state.js";
import { normalizeAddress } from "../src/core/url.js";
import { parseHTML } from "../src/engine/html-parser.js";
import { applyStyles, parseCSS } from "../src/engine/css-parser.js";

test("tab history supports back, forward and branch replacement", () => {
  const tab = new TabState();
  tab.push("https://one.example");
  tab.push("https://two.example");
  assert.equal(tab.go(-1), "https://one.example");
  assert.equal(tab.go(1), "https://two.example");
  tab.go(-1);
  tab.push("https://three.example");
  assert.equal(tab.go(1), null);
  assert.equal(tab.entries.length, 2);
  assert.equal(tab.entries[1], "https://three.example");
});

test("duplicate consecutive navigation does not duplicate history", () => {
  const tab = new TabState();
  tab.push("https://one.example");
  tab.push("https://one.example");
  assert.equal(tab.entries.length, 1);
});

test("redirect replaces the current history entry instead of adding a duplicate", () => {
  const tab = new TabState();
  tab.push("http://start.example");
  assert.equal(tab.replaceCurrent("https://final.example/path"), true);
  assert.deepEqual(tab.entries, ["https://final.example/path"]);
  assert.equal(tab.go(-1), null);
});

test("browser state keeps an active tab after closing another tab", () => {
  const browser = new BrowserState();
  const first = browser.newTab();
  const second = browser.newTab();
  browser.close(second.id);
  assert.equal(browser.active.id, first.id);
  browser.close(first.id);
  assert.ok(browser.active);
  assert.equal(browser.tabs.length, 1);
});

test("closing a tab invalidates its pending navigation request", () => {
  const browser = new BrowserState();
  const tab = browser.newTab();
  const requestId = tab.requestId;
  browser.close(tab.id);
  assert.equal(tab.requestId, requestId + 1);
  assert.notEqual(browser.active, tab);
});

test("address normalization distinguishes URLs and search queries", () => {
  assert.equal(normalizeAddress("example.com"), "https://example.com/");
  assert.equal(normalizeAddress("localhost:8000"), "http://localhost:8000");
  assert.equal(normalizeAddress("https://example.com/path"), "https://example.com/path");
  assert.equal(normalizeAddress("file:///C:/Windows/win.ini"), null);
  assert.equal(normalizeAddress("javascript:alert(1)"), null);
  assert.equal(normalizeAddress("ftp://example.com/file"), null);
  assert.equal(normalizeAddress("https://user:pass@example.com"), null);
  assert.equal(
    normalizeAddress("hello world"),
    "https://www.google.com/search?q=hello%20world"
  );
  assert.equal(normalizeAddress("   "), null);
});

test("HTML parser extracts title and decodes common entities", () => {
  const tree = parseHTML("<title>Veltor &amp; Browser</title><p>2 &lt; 3</p>");
  assert.equal(tree.title, "Veltor & Browser");
  assert.equal(tree.children[1].children[0].text, "2 < 3");
});

test("HTML parser bounds extracted title length", () => {
  const tree = parseHTML("<title>" + "A".repeat(10000) + "</title>");
  assert.equal(tree.title.length, 512);
});

test("HTML tokenizer keeps greater-than characters inside quoted attributes", () => {
  const tree = parseHTML('<p title="a > b">2 < 3 &gt; 1</p>');
  assert.equal(tree.children[0].attributes.title, "a > b");
  assert.equal(tree.children[0].children.map((node) => node.text || "").join(""), "2 < 3 > 1");
});

test("HTML parser bounds attribute count and rejects oversized attribute values", () => {
  const attributes = Array.from({ length: 300 }, (_, index) => `data-${index}="x"`).join(" ");
  const longValue = "y".repeat(9000);
  const tree = parseHTML(`<div ${attributes} title="${longValue}"></div>`);
  const node = tree.children[0];
  assert.equal(Object.keys(node.attributes).length, 128);
  assert.equal(node.attributes.title, undefined);
});

test("CSS parser applies allowed declarations and rejects URL values", () => {
  const tree = parseHTML('<div class="card">Hello</div>');
  const rules = parseCSS(
    ".card { color: navy; background: url(https://invalid.example/x); padding: 8px; }"
  );
  applyStyles(tree, rules);
  const card = tree.children[0];
  assert.equal(card.computedStyle.color, "navy");
  assert.equal(card.computedStyle.padding, "8px");
  assert.equal(card.computedStyle.background, undefined);
  assert.equal(card.computedStyle["background-image"], undefined);
});

test("CSS parser caps rule count and rejects oversized or dangerous values", () => {
  const rules = parseCSS(
    Array.from({ length: 300 }, (_, index) => `.c${index} { color: red; }`).join("\n") +
    ".bad { background-color: u\\72l(https://evil.example); color: " + "x".repeat(300) + "; }"
  );
  assert.ok(rules.length <= 128);
  assert.ok(rules.every((rule) => rule.declarations.color !== undefined ||
    rule.declarations.background === undefined));
});

test("CSS parser allows normal dimensions and rejects oversized or computed dimensions", () => {
  const tree = parseHTML('<div id="safe"></div><div id="large"></div><div id="computed"></div>');
  const rules = parseCSS(
    "#safe { font-size: 16px; padding: 12px; width: 800px; }" +
    "#large { font-size: 999999px; padding: 5000px; width: 99999999px; }" +
    "#computed { width: calc(100vw * 999999); }"
  );
  applyStyles(tree, rules);
  const safe = tree.children[0];
  const large = tree.children[1];
  const computed = tree.children[2];
  assert.equal(safe.computedStyle["font-size"], "16px");
  assert.equal(safe.computedStyle.padding, "12px");
  assert.equal(safe.computedStyle.width, "800px");
  assert.equal(large.computedStyle["font-size"], undefined);
  assert.equal(large.computedStyle.padding, undefined);
  assert.equal(large.computedStyle.width, undefined);
  assert.equal(computed.computedStyle.width, undefined);
});

test("HTML parser recovers from omitted paragraph and list item end tags", () => {
  const tree = parseHTML("<ul><li>one<li>two</ul><p>first<p>second");
  const list = tree.children[0];
  assert.equal(list.children.length, 2);
  assert.equal(list.children[0].children[0].text, "one");
  assert.equal(list.children[1].children[0].text, "two");
  assert.equal(tree.children[1].tagName, "p");
  assert.equal(tree.children[2].tagName, "p");
});

test("HTML parser ignores duplicate attributes after the first value", () => {
  const tree = parseHTML("<a href=https://safe.example href=javascript:bad()>link</a>");
  assert.equal(tree.children[0].attributes.href, "https://safe.example");
});

test("HTML parser replaces invalid numeric code points", () => {
  const tree = parseHTML("<p>&#xD800; &#x110000;</p>");
  assert.equal(tree.children[0].children[0].text, "\ufffd \ufffd");
});

test("HTML parser rejects excessive nesting before recursive processing can overflow", () => {
  const deeplyNested = "<div>".repeat(300) + "content" + "</div>".repeat(300);
  assert.throws(() => parseHTML(deeplyNested), /nesting is too deep/);
});

test("HTML parser rejects documents with too many generated nodes", () => {
  const manyNodes = "<i></i>".repeat(100001);
  assert.throws(() => parseHTML(manyNodes), /too many nodes/);
});

test("HTML parser rejects pathological token streams without building a huge token array", () => {
  assert.throws(() => parseHTML("<".repeat(250001)), /too many tokens/);
});
