import test from "node:test";
import assert from "node:assert/strict";
import { createElementFromTree } from "../src/engine/renderer.js";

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
      }]
    }, "https://example.com/path/page.html");

    const safeLink = fragment.children[0];
    assert.equal(safeLink.attributes.href, "https://example.com/account");
    assert.equal(safeLink.attributes.onclick, undefined);
    assert.equal(safeLink.attributes.style, undefined);
    assert.equal(safeLink.attributes.target, "_blank");
    assert.equal(safeLink.attributes.rel, "noopener noreferrer");
    assert.equal(fragment.children[1].attributes.href, undefined);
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
