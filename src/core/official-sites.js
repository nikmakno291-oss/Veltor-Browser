const OFFICIAL_SITES = Object.freeze([
  { name: "YouTube", domain: "youtube.com", brand: "youtube", aliases: ["youtube", "ютуб"] },
  { name: "Google", domain: "google.com", brand: "google", aliases: ["google", "гугл"] },
  { name: "Wikipedia", domain: "wikipedia.org", brand: "wikipedia", aliases: ["wikipedia", "википедия"] },
  { name: "GitHub", domain: "github.com", brand: "github", aliases: ["github", "гитхаб"] },
  { name: "MDN Web Docs", domain: "developer.mozilla.org", brand: "mdn", aliases: ["mdn", "mdn web docs"] },
  { name: "ChatGPT", domain: "chatgpt.com", brand: "chatgpt", aliases: ["chatgpt", "чатгпт"] },
  { name: "OpenAI", domain: "openai.com", brand: "openai", aliases: ["openai", "опенаи"] },
  { name: "Яндекс", domain: "yandex.ru", brand: "yandex", aliases: ["яндекс", "yandex"] },
  { name: "Reddit", domain: "reddit.com", brand: "reddit", aliases: ["reddit", "реддит"] },
  { name: "Steam", domain: "store.steampowered.com", brand: "steam", aliases: ["steam", "стим"] },
  { name: "Microsoft", domain: "microsoft.com", brand: "microsoft", aliases: ["microsoft", "майкрософт"] },
  { name: "Apple", domain: "apple.com", brand: "apple", aliases: ["apple", "эпл"] },
  { name: "Ozon", domain: "ozon.ru", brand: "ozon", aliases: ["ozon", "озон"] },
  { name: "VK", domain: "vk.com", brand: "vk", aliases: ["vk", "вк", "вконтакте"] },
  { name: "Discord", domain: "discord.com", brand: "discord", aliases: ["discord", "дискорд"] },
  { name: "Telegram", domain: "telegram.org", brand: "telegram", aliases: ["telegram", "телеграм"] }
]);

function normalizeSearchName(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .toLocaleLowerCase("ru")
    .replace(/(?<![\p{L}\p{N}])(?:официальный|official)(?![\p{L}\p{N}])/gu, " ")
    .replace(/(?<![\p{L}\p{N}])(?:сайт|website|site)(?![\p{L}\p{N}])/gu, " ")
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
    const brand = site.brand;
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
