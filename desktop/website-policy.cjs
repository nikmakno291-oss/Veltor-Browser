"use strict";

function normalizeWebsiteUrl(value) {
  if (typeof value !== "string" || value.length < 1 || value.length > 2048) {
    return null;
  }

  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol)) return null;
    if (!url.hostname || url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

module.exports = { normalizeWebsiteUrl };
