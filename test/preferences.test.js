import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_PREFERENCES, PreferencesStore, normalizePreferences } from "../src/core/preferences.js";

function createMemoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); }
  };
}

test("preferences use safe defaults", () => {
  assert.deepEqual(normalizePreferences({}), { ...DEFAULT_PREFERENCES });
});

test("preferences reject unknown options and clamp interface scale", () => {
  const result = normalizePreferences({
    theme: "neon", memoryMode: "unlimited", fontScale: 999,
    compactUI: "yes", protectWebRTC: false
  });
  assert.equal(result.theme, "midnight");
  assert.equal(result.memoryMode, "balanced");
  assert.equal(result.fontScale, 120);
  assert.equal(result.compactUI, false);
  assert.equal(result.protectWebRTC, false);
});

test("preference updates persist across store instances", () => {
  const storage = createMemoryStorage();
  new PreferencesStore(storage).update({ theme: "light", memoryMode: "low", compactUI: true });
  const restored = new PreferencesStore(storage);
  assert.equal(restored.get("theme"), "light");
  assert.equal(restored.get("memoryMode"), "low");
  assert.equal(restored.get("compactUI"), true);
});

test("corrupted settings fall back to defaults", () => {
  const storage = createMemoryStorage({ "veltor.preferences.v1": "{broken" });
  assert.deepEqual(new PreferencesStore(storage).getAll(), { ...DEFAULT_PREFERENCES });
});
