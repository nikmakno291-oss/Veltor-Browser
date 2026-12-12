"use strict";

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const MAX_REDIRECTS = 10;
const MAX_RESPONSE_BYTES = 20 * 1024 * 1024;

function normalizePageRequest(rawUrl, maxBytes) {
  if (typeof rawUrl !== "string" || rawUrl.length > 2048) {
    throw new Error("Invalid page address.");
  }

  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error("Invalid page address.");
  }

  if (!["http:", "https:"].includes(url.protocol) ||
      !url.hostname || url.username || url.password) {
    throw new Error("Only HTTP and HTTPS page addresses without credentials are supported.");
  }

  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1 || maxBytes > MAX_RESPONSE_BYTES) {
    throw new Error("Invalid page size limit.");
  }

  return { url: url.href, maxBytes };
}

function decodePageText(bytes, contentType) {
  const charsetMatch = String(contentType || "").match(/\bcharset\s*=\s*["']?([^;"'\s]+)/i);
  const charset = charsetMatch?.[1] || "utf-8";
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

async function readLimitedText(response, maxBytes, contentType) {
  const declaredLength = Number(response.headers.get("content-length") || 0);
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    throw new Error("The page exceeds the selected memory limit.");
  }

  if (!response.body?.getReader) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength > maxBytes) {
      throw new Error("The page exceeds the selected memory limit.");
    }
    return decodePageText(bytes, contentType);
  }

  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel("Page size limit exceeded").catch(() => {});
        throw new Error("The page exceeds the selected memory limit.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return decodePageText(bytes, contentType);
}

async function fetchPage(net, rawUrl, maxBytes, options = {}) {
  if (!net || typeof net.fetch !== "function") {
    throw new Error("Electron network service is unavailable.");
  }

  const request = normalizePageRequest(rawUrl, maxBytes);
  const signal = options.signal;
  let currentUrl = request.url;
  let response = null;

  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
    response = await net.fetch(currentUrl, {
      method: "GET",
      redirect: "manual",
      credentials: "omit",
      signal,
      headers: {
        Accept: "text/html, text/plain;q=0.9"
      }
    });

    if (!REDIRECT_STATUSES.has(response.status)) break;

    const location = response.headers.get("location");
    await response.body?.cancel().catch(() => {});
    if (!location) break;
    if (location.length > 2048) {
      throw new Error("The page returned an oversized redirect address.");
    }
    if (redirects === MAX_REDIRECTS) {
      throw new Error("The page exceeded the redirect limit.");
    }

    let nextUrl;
    try {
      nextUrl = new URL(location, currentUrl);
    } catch {
      throw new Error("The page returned an invalid redirect address.");
    }

    if (!["http:", "https:"].includes(nextUrl.protocol) ||
        !nextUrl.hostname || nextUrl.username || nextUrl.password ||
        nextUrl.href.length > 2048) {
      throw new Error("The page redirected to an unsupported address.");
    }
    currentUrl = nextUrl.href;
  }

  const contentType = response.headers.get("content-type") || "";
  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      url: currentUrl,
      contentType,
      text: ""
    };
  }

  const mediaType = contentType.split(";")[0].trim().toLowerCase();
  if (mediaType !== "text/html" && mediaType !== "text/plain") {
    return {
      ok: true,
      status: response.status,
      url: currentUrl,
      contentType,
      text: ""
    };
  }

  const text = await readLimitedText(response, request.maxBytes, contentType);
  return {
    ok: true,
    status: response.status,
    url: currentUrl,
    contentType,
    text
  };
}

module.exports = { fetchPage, normalizePageRequest };
