const STORAGE_KEY = "veltor.preferences.v1";

export const DEFAULT_PREFERENCES = Object.freeze({
  theme: "midnight",
  fontScale: 100,
  compactUI: false,
  memoryMode: "balanced",
  protectWebRTC: true
});

const THEMES = new Set(["midnight", "light", "graphite"]);
const MEMORY_MODES = new Set(["low", "balanced", "performance"]);

export function normalizePreferences(value = {}) {
  const input = value && typeof value === "object" ? value : {};
  const scale = Number(input.fontScale);
  return {
    theme: THEMES.has(input.theme) ? input.theme : DEFAULT_PREFERENCES.theme,
    fontScale: Number.isFinite(scale) ? Math.min(120, Math.max(90, Math.round(scale))) : 100,
    compactUI: input.compactUI === true,
    memoryMode: MEMORY_MODES.has(input.memoryMode) ? input.memoryMode : "balanced",
    protectWebRTC: input.protectWebRTC !== false
  };
}

function defaultStorage() {
  try { return globalThis.localStorage || null; } catch { return null; }
}

export class PreferencesStore {
  constructor(storage = defaultStorage()) {
    this.storage = storage;
    this.value = this.load();
  }
  load() {
    try {
      const raw = this.storage?.getItem(STORAGE_KEY);
      return normalizePreferences(raw ? JSON.parse(raw) : DEFAULT_PREFERENCES);
    } catch {
      return normalizePreferences(DEFAULT_PREFERENCES);
    }
  }
  get(key) { return this.value[key]; }
  getAll() { return { ...this.value }; }
  update(patch) {
    this.value = normalizePreferences({ ...this.value, ...patch });
    try { this.storage?.setItem(STORAGE_KEY, JSON.stringify(this.value)); } catch {}
    return this.getAll();
  }
  reset() {
    this.value = normalizePreferences(DEFAULT_PREFERENCES);
    try { this.storage?.setItem(STORAGE_KEY, JSON.stringify(this.value)); } catch {}
    return this.getAll();
  }
}
