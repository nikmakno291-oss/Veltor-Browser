const SEARCH_ENDPOINT = "https://www.google.com/search?q=";

export function normalizeAddress(input) {
  const value = String(input ?? "").trim();
  if (!value) return null;

  if (/^(?:localhost|127\.0\.0\.1)(?::\d+)?(?:\/|$)/i.test(value)) {
    return "http://" + value;
  }

  if (/^https?:\/\//i.test(value)) {
    try {
      const url = new URL(value);
      if (!url.hostname || url.username || url.password) return null;
      return url.href;
    } catch {
      return null;
    }
  }

  // Never pass local-file, script, data, FTP or custom-protocol URLs to fetch().
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value) ||
      /^(?:javascript|data|file|vbscript|ftp|blob):/i.test(value)) {
    return null;
  }

  if (/[\s\u0000-\u001f]/.test(value)) {
    return SEARCH_ENDPOINT + encodeURIComponent(value);
  }

  if (value.includes(".") && !value.includes(" ")) {
    try {
      const url = new URL("https://" + value);
      if (url.hostname && !url.username && !url.password) return url.href;
    } catch {
      // Treat invalid address text as a search query.
    }
  }

  return SEARCH_ENDPOINT + encodeURIComponent(value);
}
