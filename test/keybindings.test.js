import test from "node:test";
import assert from "node:assert/strict";
import { handleBrowserShortcut } from "../src/core/keybindings.js";

function createEvent(overrides = {}) {
  return {
    key: "x",
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    repeat: false,
    prevented: false,
    preventDefault() { this.prevented = true; },
    ...overrides
  };
}

function createActions(calls) {
  return Object.fromEntries(
    ["focusAddress", "newTab", "closeTab", "reload", "back", "forward"]
      .map((name) => [name, () => calls.push(name)])
  );
}

test("Ctrl and Command shortcuts call the matching browser actions", () => {
  const cases = [
    [{ key: "l", ctrlKey: true }, "focusAddress"],
    [{ key: "t", ctrlKey: true }, "newTab"],
    [{ key: "w", ctrlKey: true }, "closeTab"],
    [{ key: "r", ctrlKey: true }, "reload"],
    [{ key: "L", metaKey: true }, "focusAddress"],
    [{ key: "T", metaKey: true }, "newTab"]
  ];

  for (const [input, expected] of cases) {
    const event = createEvent(input);
    const calls = [];
    assert.equal(handleBrowserShortcut(event, createActions(calls)), true);
    assert.deepEqual(calls, [expected]);
    assert.equal(event.prevented, true);
  }
});

test("Alt plus arrow keys navigate backward and forward", () => {
  for (const [key, expected] of [["ArrowLeft", "back"], ["ArrowRight", "forward"]]) {
    const event = createEvent({ key, altKey: true });
    const calls = [];
    assert.equal(handleBrowserShortcut(event, createActions(calls)), true);
    assert.deepEqual(calls, [expected]);
    assert.equal(event.prevented, true);
  }
});

test("repeated tab and reload shortcuts are prevented without repeating the action", () => {
  for (const [key, action] of [["t", "newTab"], ["w", "closeTab"], ["r", "reload"]]) {
    const event = createEvent({ key, ctrlKey: true, repeat: true });
    const calls = [];
    assert.equal(handleBrowserShortcut(event, createActions(calls)), true);
    assert.deepEqual(calls, []);
    assert.equal(event.prevented, true);
  }
});

test("repeated address and history shortcuts remain usable", () => {
  for (const [input, expected] of [
    [{ key: "l", ctrlKey: true, repeat: true }, "focusAddress"],
    [{ key: "ArrowLeft", altKey: true, repeat: true }, "back"]
  ]) {
    const event = createEvent(input);
    const calls = [];
    assert.equal(handleBrowserShortcut(event, createActions(calls)), true);
    assert.deepEqual(calls, [expected]);
  }
});

test("unrelated keyboard combinations are left untouched", () => {
  for (const input of [
    { key: "s", ctrlKey: true },
    { key: "t" },
    { key: "ArrowLeft", ctrlKey: true },
    { key: "ArrowLeft", altKey: true, ctrlKey: true }
  ]) {
    const event = createEvent(input);
    const calls = [];
    assert.equal(handleBrowserShortcut(event, createActions(calls)), false);
    assert.deepEqual(calls, []);
    assert.equal(event.prevented, false);
  }
});
