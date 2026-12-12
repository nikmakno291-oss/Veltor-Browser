import { detectLookalikeDomain, isPunycodeHostname } from "./official-sites.js";

const MAX_SCAN_CHARS = 2 * 1024 * 1024;

function addFinding(findings, code, severity) {
  if (!findings.some((item) => item.code === code)) findings.push({ code, severity });
}

function readAttribute(attributes, name) {
  const escaped = name.replace(/[.*+?^\u0024{}()|[\]\\]/g, "\\$&");
  const match = String(attributes).match(new RegExp(
    "\\b" + escaped + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))",
    "i"
  ));
  return match ? (match[1] ?? match[2] ?? match[3] ?? "") : "";
}

function isInsecureTarget(action, pageUrl) {
  try {
    const target = action ? new URL(action, pageUrl) : new URL(pageUrl);
    return target.protocol === "http:";
  } catch {
    return false;
  }
}

export function scanPageSource(source, pageUrl) {
  const html = String(source ?? "");
  const sample = html.slice(0, MAX_SCAN_CHARS);
  const findings = [];
  let parsedUrl;

  try {
    parsedUrl = new URL(pageUrl);
  } catch {
    return { status: "unknown", findings: [], scannedBytes: 0, truncated: false };
  }

  if (parsedUrl.protocol === "http:") {
    addFinding(findings, "insecure-connection", "warning");
  }

  if (isPunycodeHostname(parsedUrl.hostname)) {
    addFinding(findings, "punycode-domain", "warning");
  }

  const lookalike = detectLookalikeDomain(parsedUrl.hostname);
  if (lookalike) {
    addFinding(findings, "lookalike-domain", "danger");
  }

  const forms = sample.matchAll(/<form\b([^>]*)>([\s\S]{0,12000}?)<\/form\s*>/gi);
  for (const form of forms) {
    if (!/<input\b[^>]*\btype\s*=\s*(?:"password"|'password'|password(?=[\s/>]))/i.test(form[2])) {
      continue;
    }
    const action = readAttribute(form[1], "action");
    if (isInsecureTarget(action, parsedUrl.href)) {
      addFinding(findings, "password-form-insecure", "danger");
    }
  }

  const scripts = sample.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi);
  for (const script of scripts) {
    const attributes = script[1];
    const code = script[2] || "";
    const externalSource = readAttribute(attributes, "src");
    if (externalSource) {
      try {
        const scriptUrl = new URL(externalSource, parsedUrl.href);
        if (scriptUrl.origin !== parsedUrl.origin) {
          addFinding(findings, "external-script", "warning");
        }
      } catch {
        addFinding(findings, "external-script", "warning");
      }
    }

    const usesEval = /\beval\s*\(/i.test(code) || /\bnew\s+Function\s*\(/i.test(code);
    const decodesPayload = /\batob\s*\(/i.test(code) ||
      /\bunescape\s*\(/i.test(code) ||
      /\bString\s*\.\s*fromCharCode\s*\(/i.test(code);
    if (usesEval && decodesPayload) {
      addFinding(findings, "obfuscated-script", "danger");
    }
  }

  if (/<(?:iframe|object|embed)\b/i.test(sample)) {
    addFinding(findings, "embedded-active-content", "warning");
  }

  const truncated = html.length > MAX_SCAN_CHARS;
  if (truncated) addFinding(findings, "scan-truncated", "warning");

  return {
    status: findings.some((item) => item.severity === "danger")
      ? "danger"
      : findings.length ? "warning" : html.length ? "clear" : "unknown",
    findings,
    scannedBytes: new TextEncoder().encode(sample).byteLength,
    truncated
  };
}
