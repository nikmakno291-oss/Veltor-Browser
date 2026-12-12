const HISTORY_KEY = "veltor.history.v1";
const BOOKMARK_KEY = "veltor.bookmarks.v1";
const MAX_SAVED_ITEMS = 500;
const MAX_TITLE_LENGTH = 256;
const MAX_URL_LENGTH = 2048;

function defaultStorage() {
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
}

function read(key, storage) {
  try {
    const value = JSON.parse(storage?.getItem(key) || "[]");
    return Array.isArray(value) ? value.slice(-MAX_SAVED_ITEMS) : [];
  } catch {
    return [];
  }
}

function write(key, value, storage) {
  try {
    storage?.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    console.warn("Veltor storage:", error);
    return false;
  }
}

function normalizePageUrl(value) {
  if (typeof value !== "string" || value.length > MAX_URL_LENGTH) return null;
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) ||
        !url.hostname || url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

function normalizeItem(item, includeDate = false) {
  if (!item || typeof item !== "object" || Array.isArray(item)) return null;
  const url = normalizePageUrl(item.url);
  if (!url) return null;

  let title = typeof item.title === "string" ? item.title.trim() : "";
  if (!title) title = new URL(url).hostname;
  title = title.slice(0, MAX_TITLE_LENGTH);

  const normalized = { url, title };
  if (includeDate) {
    normalized.visitedAt = Number.isFinite(item.visitedAt)
      ? item.visitedAt
      : 0;
  }
  return normalized;
}

export class Storage {
  constructor(storage = defaultStorage()) {
    this.storage = storage;
  }

  getHistory() {
    return read(HISTORY_KEY, this.storage)
      .map((item) => normalizeItem(item, true))
      .filter(Boolean);
  }

  addHistory(item) {
    const normalized = normalizeItem(item, true);
    if (!normalized) return false;
    const list = this.getHistory().filter((entry) => entry.url !== normalized.url);
    list.push(normalized);
    return write(HISTORY_KEY, list.slice(-MAX_SAVED_ITEMS), this.storage);
  }

  getBookmarks() {
    return read(BOOKMARK_KEY, this.storage)
      .map((item) => normalizeItem(item))
      .filter(Boolean);
  }

  addBookmark(item) {
    const normalized = normalizeItem(item);
    if (!normalized) return false;
    const list = this.getBookmarks();
    if (list.some((entry) => entry.url === normalized.url)) return true;
    if (list.length >= MAX_SAVED_ITEMS) list.shift();
    list.push(normalized);
    return write(BOOKMARK_KEY, list, this.storage);
  }

  removeBookmark(url) {
    const normalizedUrl = normalizePageUrl(url);
    if (!normalizedUrl) return false;
    return write(
      BOOKMARK_KEY,
      this.getBookmarks().filter((entry) => entry.url !== normalizedUrl),
      this.storage
    );
  }

  clearHistory() {
    return write(HISTORY_KEY, [], this.storage);
  }
}
