import test from "node:test";
import assert from "node:assert/strict";
import { Storage } from "../src/core/storage.js";

function makeStorage(seed = {}) {
  const values = new Map(Object.entries(seed));
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    values
  };
}

test("history and bookmarks discard malformed and unsafe saved entries", () => {
  const fake = makeStorage({
    "veltor.history.v1": JSON.stringify([
      null,
      "bad",
      { url: "javascript:alert(1)", title: "bad", visitedAt: 1 },
      { url: "https://example.com", title: "Example", visitedAt: 10 },
      { url: "https://user:pass@example.com", title: "credentials", visitedAt: 11 }
    ]),
    "veltor.bookmarks.v1": JSON.stringify([
      null,
      { url: "file:///C:/secret", title: "unsafe" },
      { url: "https://example.org", title: "Org" }
    ])
  });
  const store = new Storage(fake);
  assert.deepEqual(store.getHistory(), [{
    url: "https://example.com/",
    title: "Example",
    visitedAt: 10
  }]);
  assert.deepEqual(store.getBookmarks(), [{
    url: "https://example.org/",
    title: "Org"
  }]);
});

test("history and bookmarks impose a bounded item count", () => {
  const fake = makeStorage({
    "veltor.history.v1": JSON.stringify(Array.from({ length: 700 }, (_, i) => ({
      url: `https://history-${i}.example/`,
      title: "History",
      visitedAt: i
    }))),
    "veltor.bookmarks.v1": JSON.stringify(Array.from({ length: 700 }, (_, i) => ({
      url: `https://bookmark-${i}.example/`,
      title: "Bookmark"
    })))
  });
  const store = new Storage(fake);
  assert.equal(store.getHistory().length, 500);
  assert.equal(store.getBookmarks().length, 500);
});

test("new storage entries reject unsafe addresses and accept valid HTTPS pages", () => {
  const fake = makeStorage();
  const store = new Storage(fake);
  assert.equal(store.addBookmark({ url: "javascript:alert(1)", title: "Bad" }), false);
  assert.equal(store.addHistory({ url: "file:///C:/secret", title: "Bad" }), false);
  assert.equal(store.addBookmark({ url: "https://example.com", title: "Example" }), true);
  assert.equal(store.addHistory({ url: "https://example.com", title: "Example", visitedAt: 5 }), true);
});
