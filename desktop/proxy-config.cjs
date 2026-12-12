"use strict";

const ALLOWED_PROTOCOLS = new Set(["http:", "https:", "socks4:", "socks5:"]);

function normalizeProxyServer(value) {
  if (typeof value !== "string" || value.length > 512) {
    throw new Error("Enter a valid proxy address.");
  }

  let parsed;
  try {
    parsed = new URL(value.trim());
  } catch {
    throw new Error("Proxy address must include a protocol and port.");
  }

  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
    throw new Error("Supported proxy protocols: HTTP, HTTPS, SOCKS4 and SOCKS5.");
  }
  const authority = value.trim().slice(value.trim().indexOf("://") + 3).split("/")[0];
  const hasExplicitPort = /:\\d+$/.test(authority);
  if (!parsed.hostname || (!parsed.port && !hasExplicitPort)) {
    throw new Error("Proxy address must include a host and port.");
  }
  if (parsed.username || parsed.password || parsed.pathname !== "/" || parsed.search || parsed.hash) {
    throw new Error("Do not include a login, password, path or query in the proxy address.");
  }

  return parsed.protocol + "//" + parsed.hostname + ":" + parsed.port;
}

module.exports = { normalizeProxyServer };
