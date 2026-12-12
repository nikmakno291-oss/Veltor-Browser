const OFFICIAL_SITES = Object.freeze([
  { name: "YouTube", domain: "youtube.com", aliases: ["youtube", "ютуб"] },
  { name: "Google", domain: "google.com", aliases: ["google", "гугл"] },
  { name: "Wikipedia", domain: "wikipedia.org", aliases: ["wikipedia", "википедия"] },
  { name: "GitHub", domain: "github.com", aliases: ["github", "гитхаб"] },
  { name: "MDN Web Docs", domain: "developer.mozilla.org", aliases: ["mdn", "mdn web docs"] },
  { name: "ChatGPT", domain: "chatgpt.com", aliases: ["chatgpt", "чатгпт"] },
  { name: "OpenAI", domain: "openai.com", aliases: ["openai", "опенаи"] },
  { name: "Яндекс", domain: "yandex.ru", aliases: ["яндекс", "yandex"] },
  { name: "Reddit", domain: "reddit.com", aliases: ["reddit", "реддит"] },
  { name: "Steam", domain: "store.steampowered.com", aliases: ["steam", "стим"] },
  { name: "Microsoft", domain: "microsoft.com", aliases: ["microsoft", "майкрософт"] },
  { name: "Apple", domain: "apple.com", aliases: ["apple", "эпл"] },
  { name: "Ozon", domain: "ozon.ru", aliases: ["ozon", "озон"] },
  { name: "VK", domain: "vk.com", aliases: ["vk", "вк", "вконтакте"] },
  { name: "Discord", domain: "discord.com", aliases: ["discord", "дискорд"] },
  { name: "Telegram", domain: "telegram.org", aliases: ["telegram", "телеграм"] }
]);

function normalizeSearchName(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .toLocaleLowerCase("ru")
    .replace(/\b(?:официальный|official)\b/gu, " ")
    .replace(/\b(?:сайт|website|site)\b/gu, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/gu, " ");
}

function parseHostname(value) {
  try {
    const raw = String(value ?? "").trim();
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : "https://" + raw);
    return url.hostname.toLowerCase().replace(/\.$/, "");
  } catch {
    return "";
  }
}

export function resolveOfficialSite(query) {
  const normalized = normalizeSearchName(query);
  if (!normalized) return null;

  const site = OFFICIAL_SITES.find((entry) =>
    entry.aliases.some((alias) => normalizeSearchName(alias) === normalized)
  );
  if (!site) return null;

  return Object.freeze({
    name: site.name,
    domain: site.domain,
    url: "https://" + site.domain + "/"
  });
}

export function findOfficialSiteByHost(value) {
  const hostname = parseHostname(value);
  if (!hostname) return null;

  const site = OFFICIAL_SITES.find((entry) =>
    hostname === entry.domain || hostname.endsWith("." + entry.domain)
  );
  return site ? Object.freeze({ name: site.name, domain: site.domain }) : null;
}

export function detectLookalikeDomain(value) {
  const hostname = parseHostname(value);
  if (!hostname || findOfficialSiteByHost(hostname)) return null;

  for (const site of OFFICIAL_SITES) {
    const brand = site.domain.split(".")[0];
    if (hostname.includes(brand)) {
      return Object.freeze({
        name: site.name,
        domain: site.domain,
        hostname
      });
    }
  }
  return null;
}

export function isPunycodeHostname(value) {
  const hostname = parseHostname(value);
  return hostname.split(".").some((label) => label.startsWith("xn--"));
}
