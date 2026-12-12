import test from "node:test";
import assert from "node:assert/strict";
import { createElementFromTree } from "../src/engine/renderer.js";
import { parseHTML } from "../src/engine/html-parser.js";

function installFakeDocument() {
  const created = [];
  function makeNode(type, name = "", text = "") {
    return {
      nodeType: type,
      tagName: name.toUpperCase(),
      textContent: text,
      attributes: {},
      children: [],
      style: { values: {}, setProperty(key, value) { this.values[key] = value; } },
      setAttribute(key, value) { this.attributes[key] = value; },
      append(child) { this.children.push(child); }
    };
  }
  const fake = {
    createDocumentFragment() { const node = makeNode(11, "#fragment"); created.push(node); return node; },
    createTextNode(text) { return makeNode(3, "#text", text); },
    createElement(name) { const node = makeNode(1, name); created.push(node); return node; }
  };
  return { fake, created };
}

test("renderer resolves relative links and drops unsafe protocols and event attributes", () => {
  const previous = globalThis.document;
  const { fake } = installFakeDocument();
  globalThis.document = fake;
  try {
    const fragment = createElementFromTree({
      children: [{
        tagName: "a",
        attributes: {
          href: "../account",
          onclick: "alert(1)",
          style: "background:url(javascript:alert(1))"
        },
        children: [{ tagName: "#text", text: "Account" }]
      }, {
        tagName: "a",
        attributes: { href: "javascript:alert(1)" },
        children: [{ tagName: "#text", text: "Unsafe" }]
      }, {
        tagName: "a",
        attributes: { href: "https://user:secret@example.net/private" },
        children: [{ tagName: "#text", text: "Credentials" }]
      }, {
        tagName: "a",
        attributes: { href: "https://example.net/" + "x".repeat(3000) },
        children: [{ tagName: "#text", text: "Too long" }]
      }]
    }, "https://example.com/path/page.html");

    const safeLink = fragment.children[0];
    assert.equal(safeLink.attributes.href, "https://example.com/account");
    assert.equal(safeLink.attributes.onclick, undefined);
    assert.equal(safeLink.attributes.style, undefined);
    assert.equal(safeLink.target, "_blank");
    assert.equal(safeLink.rel, "noopener noreferrer");
    assert.equal(fragment.children[1].attributes.href, undefined);
    assert.equal(fragment.children[2].attributes.href, undefined);
    assert.equal(fragment.children[3].attributes.href, undefined);
  } finally {
    globalThis.document = previous;
  }
});

test("renderer rejects data images and removes script and iframe elements", () => {
  const previous = globalThis.document;
  const { fake } = installFakeDocument();
  globalThis.document = fake;
  try {
    const fragment = createElementFromTree({
      children: [{
        tagName: "img",
        attributes: { src: "data:text/html,unsafe", onerror: "alert(1)" },
        children: []
      }, {
        tagName: "script",
        attributes: {},
        children: [{ tagName: "#text", text: "alert(1)" }]
      }, {
        tagName: "iframe",
        attributes: { src: "https://evil.example" },
        children: []
      }]
    }, "https://example.com/");
    assert.equal(fragment.children.length, 1);
    assert.equal(fragment.children[0].attributes.src, undefined);
    assert.equal(fragment.children[0].attributes.onerror, undefined);
    assert.equal(fragment.children[0].loading, "lazy");
  } finally {
    globalThis.document = previous;
  }
});

test("renderer preserves standard HTML body and semantic containers while hiding head metadata", () => {
  const previous = globalThis.document;
  const { fake } = installFakeDocument();
  globalThis.document = fake;
  try {
    const tree = parseHTML(
      "<!doctype html><html><head><title>Page title</title>" +
      "<style>body { color: red; }</style></head>" +
      "<body><header>Top</header><main><h1>Visible heading</h1></main></body></html>"
    );
    const fragment = createElementFromTree(tree, "https://example.com/");
    assert.equal(tree.title, "Page title");
    assert.equal(fragment.children.length, 1);
    const html = fragment.children[0];
    assert.equal(html.tagName, "HTML");
    assert.equal(html.children.length, 1);
    const body = html.children[0];
    assert.equal(body.tagName, "BODY");
    assert.deepEqual(body.children.map((node) => node.tagName), ["HEADER", "MAIN"]);
    assert.equal(body.children[1].children[0].tagName, "H1");
  } finally {
    globalThis.document = previous;
  }
});
