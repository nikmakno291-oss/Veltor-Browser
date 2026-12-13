import { createElementFromTree } from "./engine/renderer.js";
import { parseHTML } from "./engine/html-parser.js";
import { parseCSS, applyStyles } from "./engine/css-parser.js";
import { BrowserState } from "./core/state.js";
import { normalizeAddress } from "./core/url.js";
import { Storage } from "./core/storage.js";
import { t, getLanguage, setLanguage, applyTranslations } from "./core/i18n.js";
import { PreferencesStore } from "./core/preferences.js";
import { handleBrowserShortcut } from "./core/keybindings.js";
import { resolveOfficialSite } from "./core/official-sites.js";
import { scanPageSource } from "./core/security-scanner.js";

const state = new BrowserState();
const storage = new Storage();
const preferences = new PreferencesStore();
const $ = (id) => document.getElementById(id);
const tabsNode = $("tabs");
const address = $("address");
const welcome = $("welcome");
const page = $("rendered-page");
const status = $("status");
const panel = $("panel");

function setStatus(message) {
  status.textContent = message;
}

function activeTab() {
  return state.active;
}

function cancelTabRequest(tab) {
  if (!tab) return;
  tab.abortController?.abort();
  tab.abortController = null;
  if (tab.runtimeRequestId && window.veltorRuntime?.cancelPageFetch) {
    window.veltorRuntime.cancelPageFetch(tab.runtimeRequestId).catch(() => {});
  }
  tab.runtimeRequestId = null;
}

function createTab() {
  const mode = preferences.get("memoryMode");
  const limit = mode === "low" ? 1 : mode === "performance" ? 12 : 8;
  if (state.tabs.length >= limit) {
    setStatus(t("tabLimit").replace("{limit}", String(limit)));
    return false;
  }
  state.newTab();
  renderTabs();
  showActive();
  return true;
}

function applyPreferences() {
  const values = preferences.getAll();
  document.documentElement.dataset.theme = values.theme;
  document.documentElement.style.setProperty("--ui-scale", String(values.fontScale / 100));
  document.body.classList.toggle("compact-ui", values.compactUI);
  document.body.classList.toggle("memory-low", values.memoryMode === "low");
}

function updatePreferences(patch) {
  const updated = preferences.update(patch);
  applyPreferences();
  if (window.veltorRuntime && Object.prototype.hasOwnProperty.call(patch, "protectWebRTC")) {
    window.veltorRuntime.setWebRTCProtection(updated.protectWebRTC)
      .catch(() => setStatus(t("runtimeApplyFailed")));
  }
  if (window.veltorRuntime && Object.prototype.hasOwnProperty.call(patch, "memoryMode")) {
    window.veltorRuntime.setPerformanceMode(updated.memoryMode)
      .catch(() => setStatus(t("runtimeApplyFailed")));
  }
  setStatus(t("settingsSaved"));
  openPanel("settings");
}

function renderTabs() {
  tabsNode.replaceChildren();

  state.tabs.forEach((tab) => {
    const button = document.createElement("button");
    button.className = "tab" + (tab.id === state.activeId ? " active" : "");
    button.setAttribute("role", "tab");
    button.setAttribute("aria-selected", String(tab.id === state.activeId));

    if (tab.favicon) {
      const favicon = document.createElement("img");
      favicon.className = "tab-favicon";
      favicon.src = tab.favicon;
      favicon.alt = "";
      favicon.referrerPolicy = "no-referrer";
      favicon.addEventListener("error", () => favicon.remove(), { once: true });
      button.append(favicon);
    }
    const title = document.createElement("span");
    title.className = "tab-title";
    title.textContent = !tab.url && !tab.document ? t("newTab") : tab.title;

    const close = document.createElement("span");
    close.className = "tab-close";
    close.textContent = "×";
    close.setAttribute("role", "button");
    close.setAttribute("aria-label", t("closeTab"));

    close.addEventListener("click", (event) => {
      event.stopPropagation();
      closeTab(tab);
    });

    button.append(title, close);
    button.addEventListener("click", () => {
      state.activate(tab.id);
      renderTabs();
      showActive();
    });
    tabsNode.append(button);
  });
}

function createSecurityNotice(report) {
  if (!report || report.status === "unknown") return null;

  const card = document.createElement("section");
  card.className = "security-report security-" + report.status;
  card.setAttribute("role", "status");

  const heading = document.createElement("h2");
  heading.textContent = t("securityTitle");
  card.append(heading);

  const summary = document.createElement("p");
  summary.textContent = t(
    report.status === "danger" ? "securityDanger" :
      report.status === "warning" ? "securityWarning" : "securityClear"
  );
  card.append(summary);

  if (report.findings.length) {
    const list = document.createElement("ul");
    const messageKeys = {
      "insecure-connection": "securityFindingInsecureConnection",
      "punycode-domain": "securityFindingPunycode",
      "lookalike-domain": "securityFindingLookalike",
      "password-form-insecure": "securityFindingPasswordForm",
      "external-script": "securityFindingExternalScript",
      "obfuscated-script": "securityFindingObfuscatedScript",
      "embedded-active-content": "securityFindingEmbedded",
      "scan-truncated": "securityFindingTruncated"
    };
    report.findings.forEach((finding) => {
      const item = document.createElement("li");
      item.textContent = t(messageKeys[finding.code] || "securityFindingGeneric");
      list.append(item);
    });
    card.append(list);
  }

  const limits = document.createElement("small");
  limits.textContent = t("securityLimitations");
  card.append(limits);
  return card;
}

function showActive() {
  const tab = activeTab();
  if (!tab) {
    window.veltorRuntime?.setWebsiteActive(null, false).catch(() => {});
    return;
  }

  address.value = tab.url || "";
  if (tab.document) {
    welcome.hidden = true;
    page.hidden = false;
    page.replaceChildren();
    const securityNotice = createSecurityNotice(tab.securityReport);
    if (securityNotice) page.append(securityNotice);
    page.append(tab.document.cloneNode(true));
  } else if (tab.nativeWebsite && tab.url && window.veltorRuntime?.navigateWebsite) {
    welcome.hidden = true;
    page.hidden = true;
  } else {
    welcome.hidden = false;
    page.hidden = true;
  }

  $("security-indicator").textContent =
    tab.url && tab.url.startsWith("https:") ? "◆" : "◇";
  window.veltorRuntime?.setWebsiteActive(
    tab.id,
    Boolean(tab.nativeWebsite && tab.url && panel.hidden)
  ).catch(() => {});
}

function updateVisibleTab(tab, message) {
  renderTabs();
  if (activeTab() !== tab) return;
  showActive();
  if (message) setStatus(message);
}

async function readResponseTextLimited(response, maxBytes) {
  if (!response.body?.getReader) {
    const text = await response.text();
    if (new TextEncoder().encode(text).byteLength > maxBytes) {
      throw new Error(t("documentTooLarge"));
    }
    return text;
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
        await reader.cancel("Document size limit exceeded").catch(() => {});
        throw new Error(t("documentTooLarge"));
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
  return new TextDecoder("utf-8").decode(bytes);
}

async function navigate(raw, { record = true, history = "push" } = {}) {
  const url = normalizeAddress(raw);
  if (!url) {
    setStatus(t("enterAddress"));
    return;
  }

  const tab = activeTab();
  if (!tab) return;

  if (window.veltorRuntime?.navigateWebsite) {
    cancelTabRequest(tab);
    const requestId = ++tab.requestId;
    tab.nativeWebsite = true;
    tab.nativeNavigationPending = true;
    tab.pendingRecord = record;
    tab.url = url;
    if (history === "push") tab.push(url);
    tab.title = t("loading");
    tab.document = null;
    tab.securityReport = scanPageSource("", url);
    tab.favicon = "";
    updateVisibleTab(tab, t("loadingUrl") + url);

    try {
      const result = await window.veltorRuntime.navigateWebsite(tab.id, url);
      if (requestId !== tab.requestId) return;
      const finalUrl = result?.url || url;
      tab.url = finalUrl;
      if (tab.entries[tab.index] !== finalUrl) tab.replaceCurrent(finalUrl);
      tab.title = String(result?.title || new URL(finalUrl).hostname).slice(0, 128);
      updateVisibleTab(tab);
    } catch (error) {
      if (requestId !== tab.requestId) return;
      tab.nativeNavigationPending = false;
      tab.pendingRecord = null;
      tab.nativeWebsite = false;
      const message = document.createElement("section");
      const heading = document.createElement("h2");
      heading.textContent = t("pageUnavailable");
      const detail = document.createElement("p");
      detail.textContent = String(error?.message || "Не удалось открыть сайт").slice(0, 400);
      message.append(heading, detail);
      tab.document = message;
      tab.title = t("pageUnavailable");
      updateVisibleTab(tab, t("loadError"));
    }
    return;
  }

  cancelTabRequest(tab);
  const requestId = ++tab.requestId;
  const requestKey = "tab-" + tab.id + "-request-" + requestId;
  const memoryMode = preferences.get("memoryMode");
  const maxDocumentBytes = memoryMode === "low" ? 1024 * 1024 :
    memoryMode === "performance" ? 20 * 1024 * 1024 : 8 * 1024 * 1024;
  const useDesktopNetwork = typeof window.veltorRuntime?.fetchPage === "function";
  const controller = useDesktopNetwork ? null : new AbortController();

  tab.runtimeRequestId = useDesktopNetwork ? requestKey : null;
  tab.abortController = controller;
  tab.url = url;
  if (history === "push") tab.push(url);
  tab.title = t("loading");
  tab.document = null;
  tab.securityReport = scanPageSource("", url);

  updateVisibleTab(tab, t("loadingUrl") + url);

  const timeoutId = controller
    ? setTimeout(() => controller.abort(), 30000)
    : null;

  try {
    const response = useDesktopNetwork
      ? await window.veltorRuntime.fetchPage(url, maxDocumentBytes, requestKey)
      : await fetch(url, {
          redirect: "follow",
          credentials: "omit",
          signal: controller.signal
        });

    if (requestId !== tab.requestId) return;
    if (!response.ok) throw new Error("HTTP " + response.status);

    const type = (useDesktopNetwork
      ? response.contentType
      : response.headers.get("content-type") || "").toLowerCase();

    const mediaType = type.split(";")[0].trim();
    if (mediaType !== "text/html" && mediaType !== "text/plain") {
      throw new Error(t("unsupportedType"));
    }

    const declaredLength = useDesktopNetwork
      ? 0
      : Number(response.headers.get("content-length") || 0);
    if (declaredLength > maxDocumentBytes) {
      throw new Error(t("documentTooLarge"));
    }

    const source = useDesktopNetwork
      ? response.text
      : await readResponseTextLimited(response, maxDocumentBytes);
    if (requestId !== tab.requestId) return;

    const finalUrl = response.url || url;
    tab.url = finalUrl;
    tab.replaceCurrent(finalUrl);
    tab.securityReport = scanPageSource(source, finalUrl);
    const tree = parseHTML(source);
    const styles = parseCSS(extractInlineCSS(tree));
    applyStyles(tree, styles);

    tab.document = createElementFromTree(tree, finalUrl);
    tab.title = (tree.title || new URL(finalUrl).hostname).slice(0, 128);

    if (record) {
      storage.addHistory({
        url: finalUrl,
        title: tab.title,
        visitedAt: Date.now()
      });
    }

    updateVisibleTab(tab, t("pageProcessed"));
  } catch (error) {
    if (requestId !== tab.requestId) return;

    tab.securityReport = scanPageSource("", tab.url || url);
    const message = document.createElement("section");
    const heading = document.createElement("h2");
    heading.textContent = t("pageUnavailable");

    const detail = document.createElement("p");
    const timedOut = error.name === "AbortError" ||
      /timed out/i.test(String(error.message || ""));
    detail.textContent = timedOut ? t("loadTimeout") : error.message;

    const hint = document.createElement("p");
    hint.textContent = error.name === "TypeError" && !useDesktopNetwork ? t("corsHint") : "";
    hint.hidden = !hint.textContent;

    const external = document.createElement("button");
    external.type = "button";
    external.className = "panel-action";
    external.textContent = t("openInSystemBrowser");
    external.addEventListener("click", async () => {
      try {
        if (window.veltorRuntime?.openExternal) await window.veltorRuntime.openExternal(url);
        else window.open(url, "_blank", "noopener,noreferrer");
      } catch {
        setStatus(t("externalOpenFailed"));
      }
    });

    message.append(heading, detail);
    if (!hint.hidden) message.append(hint);
    message.append(external);
    tab.document = message;
    tab.title = t("pageUnavailable");
    updateVisibleTab(tab, t("loadError"));
  } finally {
    if (timeoutId !== null) clearTimeout(timeoutId);
    if (tab.abortController === controller) tab.abortController = null;
    if (tab.runtimeRequestId === requestKey) tab.runtimeRequestId = null;
  }
}

function extractInlineCSS(tree) {
  const chunks = [];

  const walk = (node) => {
    if (node.tagName === "style") {
      chunks.push((node.children || []).map((child) => child.text || "").join(""));
    }
    (node.children || []).forEach(walk);
  };

  walk(tree);
  return chunks.join("\n");
}

function openFromInput(value) {
  const officialSite = resolveOfficialSite(value);
  if (officialSite) {
    void navigate(officialSite.url).then(() => {
      const tab = activeTab();
      if (tab?.url === officialSite.url && tab.title !== t("pageUnavailable")) {
        setStatus(t("officialSiteOpened").replace("{name}", officialSite.name));
      }
    });
    return;
  }

  const query = String(value ?? "").trim();
  const isSearchQuery = query.length > 0 &&
    !/^[a-z][a-z0-9+.-]*:\/\//i.test(query) &&
    !/^(?:localhost|127\.0\.0\.1)(?::|\/|$)/i.test(query) &&
    !(query.includes(".") && !/\s/.test(query));

  void navigate(value).then(() => {
    const tab = activeTab();
    if (isSearchQuery && tab && tab.title !== t("pageUnavailable")) {
      setStatus(t("searchResultsUnverified"));
    }
  });
}

$("address-form").addEventListener("submit", (event) => {
  event.preventDefault();
  openFromInput(address.value);
});

$("welcome-search").addEventListener("submit", (event) => {
  event.preventDefault();
  openFromInput($("welcome-input").value);
});

$("new-tab").addEventListener("click", () => {
  if (createTab()) address.focus();
});

function goBack() {
  const tab = activeTab();
  const previous = tab?.go(-1);
  if (!tab || !previous) return;
  if (!tab.nativeWebsite || !window.veltorRuntime?.goBackWebsite) {
    void navigate(previous, { record: false, history: "none" });
    return;
  }
  tab.nativeNavigationPending = true;
  tab.pendingRecord = false;
  window.veltorRuntime.goBackWebsite(tab.id).then((result) => {
    if (!result?.wentBack) {
      tab.nativeNavigationPending = false;
      tab.pendingRecord = null;
      void navigate(previous, { record: false, history: "none" });
    }
  }).catch(() => setStatus(t("loadError")));
}

function goForward() {
  const tab = activeTab();
  const next = tab?.go(1);
  if (!tab || !next) return;
  if (!tab.nativeWebsite || !window.veltorRuntime?.goForwardWebsite) {
    void navigate(next, { record: false, history: "none" });
    return;
  }
  tab.nativeNavigationPending = true;
  tab.pendingRecord = false;
  window.veltorRuntime.goForwardWebsite(tab.id).then((result) => {
    if (!result?.wentForward) {
      tab.nativeNavigationPending = false;
      tab.pendingRecord = null;
      void navigate(next, { record: false, history: "none" });
    }
  }).catch(() => setStatus(t("loadError")));
}

function reloadActive() {
  const tab = activeTab();
  if (!tab?.url) return;
  if (tab.nativeWebsite && window.veltorRuntime?.reloadWebsite) {
    tab.pendingRecord = false;
    window.veltorRuntime.reloadWebsite(tab.id).catch(() => setStatus(t("loadError")));
  } else {
    void navigate(tab.url, { record: false, history: "none" });
  }
}

function closeTab(tab) {
  if (!tab) return;
  cancelTabRequest(tab);
  window.veltorRuntime?.closeWebsiteTab(tab.id).catch(() => {});
  state.close(tab.id);
  renderTabs();
  showActive();
}

$("back").addEventListener("click", goBack);
$("forward").addEventListener("click", goForward);
$("reload").addEventListener("click", reloadActive);

$("home").addEventListener("click", () => {
  const tab = activeTab();
  if (!tab) return;
  cancelTabRequest(tab);
  tab.requestId++;
  tab.url = "";
  tab.title = t("newTab");
  tab.document = null;
  tab.securityReport = null;
  window.veltorRuntime?.closeWebsiteTab(tab.id).catch(() => {});
  tab.nativeWebsite = false;
  tab.nativeNavigationPending = false;
  tab.pendingRecord = null;
  tab.entries = [];
  tab.index = -1;
  showActive();
  renderTabs();
  setStatus(t("newTabStatus"));
});

$("bookmark").addEventListener("click", () => {
  const tab = activeTab();
  if (!tab?.url) return;
  storage.addBookmark({ url: tab.url, title: tab.title });
  setStatus(t("addedBookmark"));
});

$("history").addEventListener("click", () => openPanel("history"));
$("settings").addEventListener("click", () => openPanel("settings"));

const DEFAULT_SHORTCUTS = [
  ["Google", "https://www.google.com"],
  ["YouTube", "https://www.youtube.com"],
  ["Wikipedia", "https://www.wikipedia.org"],
  ["GitHub", "https://github.com"],
  ["MDN", "https://developer.mozilla.org"],
  ["ChatGPT", "https://chatgpt.com"],
  ["Яндекс", "https://yandex.ru"],
  ["Reddit", "https://www.reddit.com"]
];

function readCustomShortcuts() {
  try {
    const raw = localStorage.getItem("veltor.shortcuts.v1") || "[]";
    if (raw.length > 64 * 1024) return [];
    const saved = JSON.parse(raw);
    if (!Array.isArray(saved)) return [];
    return saved.filter((item) => {
      if (!item || typeof item.title !== "string" || typeof item.url !== "string" ||
          item.title.trim().length < 1 || item.title.length > 32 || item.url.length > 2048) return false;
      try {
        const url = new URL(item.url);
        return ["http:", "https:"].includes(url.protocol) &&
          !url.username && !url.password && item.title.trim().length > 0;
      } catch { return false; }
    }).slice(0, 8);
  } catch { return []; }
}

function renderQuickLinks() {
  const grid = $("quick-grid");
  if (!grid) return;
  grid.replaceChildren();

  const addTile = (title, url, removable = false) => {
    const tile = document.createElement(removable ? "div" : "button");
    if (removable) tile.className = "quick-tile";
    else tile.type = "button";
    const open = document.createElement("button");
    open.type = "button";
    open.className = removable ? "quick-site" : "";
    open.setAttribute("aria-label", title);
    const icon = document.createElement("img");
    icon.className = "quick-site-icon";
    icon.alt = "";
    icon.loading = "lazy";
    icon.decoding = "async";
    icon.referrerPolicy = "no-referrer";
    icon.src = new URL("/favicon.ico", url).href;

    const fallback = document.createElement("b");
    fallback.className = "quick-icon";
    fallback.setAttribute("aria-hidden", "true");
    fallback.textContent = Array.from(title.trim())[0]?.toUpperCase() || "V";
    icon.addEventListener("error", () => {
      icon.hidden = true;
      fallback.hidden = false;
    }, { once: true });
    fallback.hidden = true;

    const label = document.createElement("span");
    label.textContent = title;
    const openSite = () => navigate(url);
    if (removable) {
      open.append(icon, fallback, label);
      open.addEventListener("click", openSite);
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "shortcut-remove";
      remove.textContent = "×";
      remove.setAttribute("aria-label", (document.documentElement.lang === "en" ? "Remove " : "Удалить ") + title);
      remove.addEventListener("click", () => {
        const next = readCustomShortcuts().filter((item) => item.url !== url);
        try { localStorage.setItem("veltor.shortcuts.v1", JSON.stringify(next)); } catch {}
        renderQuickLinks();
      });
      tile.append(open, remove);
    } else {
      tile.append(icon, fallback, label);
      tile.addEventListener("click", openSite);
    }
    grid.append(tile);
  };

  DEFAULT_SHORTCUTS.forEach(([title, url]) => addTile(title, url));
  readCustomShortcuts().forEach((item) => addTile(item.title, item.url, true));

  const add = document.createElement("button");
  add.type = "button";
  add.className = "quick-add";
  add.innerHTML = "<span aria-hidden=\"true\">+</span><span>" +
    (document.documentElement.lang === "en" ? "Add website" : "Добавить сайт") + "</span>";
  add.addEventListener("click", () => {
    $("shortcut-form").hidden = false;
    $("shortcut-title").focus();
  });
  grid.append(add);
}

const shortcutForm = $("shortcut-form");
shortcutForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const titleInput = $("shortcut-title");
  const urlInput = $("shortcut-url");
  const error = $("shortcut-error");
  let url;
  try { url = new URL(urlInput.value.trim()); } catch {}
  if (!url || !["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    error.textContent = document.documentElement.lang === "en"
      ? "Enter a valid HTTP or HTTPS address."
      : "Укажите корректный адрес, начинающийся с http:// или https://.";
    return;
  }
  const shortcuts = readCustomShortcuts();
  if (shortcuts.length >= 8) {
    error.textContent = document.documentElement.lang === "en"
      ? "You can add up to 8 custom websites."
      : "Можно добавить не больше 8 своих сайтов.";
    return;
  }
  if (shortcuts.some((item) => item.url === url.href) ||
      DEFAULT_SHORTCUTS.some(([, address]) => address === url.href)) {
    error.textContent = document.documentElement.lang === "en"
      ? "This website is already on the start page."
      : "Этот сайт уже есть на стартовой странице.";
    return;
  }
  shortcuts.push({ title: titleInput.value.trim() || url.hostname, url: url.href });
  try {
    localStorage.setItem("veltor.shortcuts.v1", JSON.stringify(shortcuts));
  } catch {
    error.textContent = document.documentElement.lang === "en"
      ? "Could not save the shortcut in browser storage."
      : "Не удалось сохранить сайт в памяти браузера.";
    return;
  }
  shortcutForm.reset();
  shortcutForm.hidden = true;
  error.textContent = "";
  renderQuickLinks();
});

$("shortcut-cancel").addEventListener("click", () => {
  shortcutForm.hidden = true;
  $("shortcut-error").textContent = "";
});

renderQuickLinks();

document.querySelectorAll("[data-panel]").forEach((button) => {
  button.addEventListener("click", () => {
    if (button.dataset.panel === "home") $("home").click();
    else openPanel(button.dataset.panel);
  });
});

function createPanelItem(item, kind) {
  const row = document.createElement("div");
  row.className = "panel-item";

  const open = document.createElement("button");
  open.type = "button";
  open.className = "panel-item-open";
  open.textContent = (item.title || item.url) + " · " + item.url;
  open.addEventListener("click", () => {
    panel.hidden = true;
    navigate(item.url);
  });
  row.append(open);

  if (kind === "bookmarks") {
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = t("delete");
    remove.setAttribute("aria-label", "Удалить закладку");
    remove.addEventListener("click", (event) => {
      event.stopPropagation();
      storage.removeBookmark(item.url);
      openPanel("bookmarks");
      setStatus(t("bookmarkRemoved"));
    });
    row.append(remove);
  }

  return row;
}


function appendSettingsSection(title) {
  const heading = document.createElement("h3");
  heading.className = "settings-section-title";
  heading.textContent = title;
  panel.append(heading);
}

function appendSettingRow(title, description, control) {
  const row = document.createElement("div");
  row.className = "setting-row";
  const copy = document.createElement("div");
  copy.className = "setting-copy";
  const name = document.createElement("strong");
  name.textContent = title;
  const help = document.createElement("small");
  help.textContent = description;
  copy.append(name, help);
  row.append(copy, control);
  panel.append(row);
}

function makeSelect(options, current, onChange) {
  const select = document.createElement("select");
  select.className = "settings-select";
  options.forEach(([value, label]) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    select.append(option);
  });
  select.value = current;
  select.addEventListener("change", () => onChange(select.value));
  return select;
}

function makeToggle(current, onChange) {
  const input = document.createElement("input");
  input.type = "checkbox";
  input.className = "settings-toggle";
  input.checked = current;
  input.addEventListener("change", () => onChange(input.checked));
  return input;
}

let updatePanelElements = null;
let lastUpdateEvent = { status: "idle" };

function handleUpdateEvent(payload) {
  if (!payload || typeof payload.status !== "string") return;
  lastUpdateEvent = payload;
  const ui = updatePanelElements;
  if (!ui) return;

  ui.checkButton.disabled = false;
  ui.downloadButton.disabled = false;
  ui.installButton.disabled = false;
  ui.downloadButton.hidden = true;
  ui.installButton.hidden = true;

  switch (payload.status) {
    case "checking":
      ui.status.textContent = t("updateChecking");
      ui.checkButton.disabled = true;
      break;
    case "available":
      ui.status.textContent = t("updateAvailable")
        .replace("{version}", String(payload.version || "—"));
      ui.downloadButton.hidden = false;
      break;
    case "not-available":
      ui.status.textContent = t("updateNotAvailable");
      break;
    case "download-starting":
      ui.status.textContent = t("updateDownloadStarting");
      ui.checkButton.disabled = true;
      ui.downloadButton.hidden = false;
      ui.downloadButton.disabled = true;
      break;
    case "progress": {
      const percent = Number.isFinite(payload.percent)
        ? Math.max(0, Math.min(100, payload.percent))
        : 0;
      ui.status.textContent = t("updateDownloading")
        .replace("{percent}", percent.toFixed(1));
      ui.checkButton.disabled = true;
      ui.downloadButton.hidden = false;
      ui.downloadButton.disabled = true;
      break;
    }
    case "downloaded":
      ui.status.textContent = t("updateDownloaded")
        .replace("{version}", String(payload.version || "—"));
      ui.installButton.hidden = false;
      ui.downloadButton.hidden = true;
      break;
    case "installing":
      ui.status.textContent = t("updateInstalling");
      ui.checkButton.disabled = true;
      ui.installButton.disabled = true;
      break;
    case "unsupported":
      ui.status.textContent = t("updateUnsupported");
      ui.checkButton.disabled = true;
      break;
    case "error":
      ui.status.textContent = t("updateError")
        .replace("{message}", String(payload.message || "Unknown error").slice(0, 350));
      break;
    default:
      break;
  }
}

window.veltorRuntime?.onUpdateEvent?.(handleUpdateEvent);

function renderSettingsContent() {
  const values = preferences.getAll();
  appendSettingsSection(t("appearance"));
  appendSettingRow(t("theme"), t("themeHelp"), makeSelect([
    ["midnight", t("themeDark")], ["graphite", t("themeGraphite")], ["light", t("themeLight")]
  ], values.theme, (theme) => updatePreferences({ theme })));

  const scale = document.createElement("input");
  scale.type = "range";
  scale.min = "90";
  scale.max = "120";
  scale.step = "5";
  scale.value = String(values.fontScale);
  scale.className = "settings-range";
  scale.addEventListener("change", () => updatePreferences({ fontScale: Number(scale.value) }));
  appendSettingRow(t("fontScale"), String(values.fontScale) + "%", scale);

  appendSettingRow(t("compactUI"), t("compactUIHelp"),
    makeToggle(values.compactUI, (compactUI) => updatePreferences({ compactUI })));

  appendSettingsSection(t("performance"));
  appendSettingRow(t("memoryMode"), t("memoryModeHelp"), makeSelect([
    ["low", t("memoryLow")], ["balanced", t("memoryBalanced")], ["performance", t("memoryHigh")]
  ], values.memoryMode, (memoryMode) => updatePreferences({ memoryMode })));

  appendSettingsSection(t("privacyProtection"));
  appendSettingRow(t("webrtcProtection"), t("webrtcHelp"),
    makeToggle(values.protectWebRTC, (protectWebRTC) => updatePreferences({ protectWebRTC })));

  const proxyInput = document.createElement("input");
  proxyInput.type = "text";
  proxyInput.id = "proxy-server";
  proxyInput.className = "proxy-input";
  proxyInput.placeholder = t("proxyPlaceholder");
  proxyInput.autocomplete = "off";
  proxyInput.spellcheck = false;
  proxyInput.disabled = true;

  const proxyToggle = makeToggle(false, (enabled) => { proxyInput.disabled = !enabled; });
  const proxyControls = document.createElement("div");
  proxyControls.className = "proxy-controls";
  proxyControls.append(proxyToggle, proxyInput);
  appendSettingRow(t("proxyTitle"), t("proxyHelp"), proxyControls);

  const proxyStatus = document.createElement("p");
  proxyStatus.className = "settings-status";
  proxyStatus.textContent = window.veltorRuntime ? t("proxyLoading") : t("desktopOnly");
  panel.append(proxyStatus);

  const applyProxy = document.createElement("button");
  applyProxy.type = "button";
  applyProxy.className = "panel-action settings-wide-action";
  applyProxy.textContent = t("applyProxy");
  applyProxy.disabled = !window.veltorRuntime;
  applyProxy.addEventListener("click", async () => {
    if (!window.veltorRuntime) return;
    applyProxy.disabled = true;
    try {
      const result = await window.veltorRuntime.setProxy({
        enabled: proxyToggle.checked,
        server: proxyInput.value.trim()
      });
      proxyStatus.textContent = result.enabled
        ? t("proxyActive") + " " + result.server
        : t("proxyDisabled");
      setStatus(t("settingsSaved"));
    } catch (error) {
      proxyStatus.textContent = t("proxyError") + " " + error.message;
    } finally {
      applyProxy.disabled = false;
    }
  });
  panel.append(applyProxy);

  if (window.veltorRuntime) {
    window.veltorRuntime.getProxyState().then((result) => {
      proxyToggle.checked = result.enabled;
      proxyInput.value = result.server || "";
      proxyInput.disabled = !result.enabled;
      proxyStatus.textContent = result.enabled
        ? t("proxyActive") + " " + result.server
        : t("proxyDisabled");
    }).catch(() => { proxyStatus.textContent = t("runtimeApplyFailed"); });
  }

  appendSettingsSection(t("cacheSection"));
  const cacheButton = document.createElement("button");
  cacheButton.type = "button";
  cacheButton.className = "panel-action settings-wide-action";
  cacheButton.textContent = t("clearCacheButton");
  cacheButton.disabled = !window.veltorRuntime;
  cacheButton.addEventListener("click", async () => {
    if (!window.veltorRuntime) return;
    try {
      await window.veltorRuntime.clearCache();
      setStatus(t("cacheCleared"));
    } catch {
      setStatus(t("runtimeApplyFailed"));
    }
  });
  panel.append(cacheButton);

  const memoryButton = document.createElement("button");
  memoryButton.type = "button";
  memoryButton.className = "panel-action settings-wide-action";
  memoryButton.textContent = t("readMemory");
  memoryButton.disabled = !window.veltorRuntime;
  const memoryStatus = document.createElement("p");
  memoryStatus.className = "settings-status";
  memoryButton.addEventListener("click", async () => {
    if (!window.veltorRuntime) return;
    try {
      const result = await window.veltorRuntime.getMemoryInfo();
      memoryStatus.textContent = t("memoryUsage")
        .replace("{mb}", String(result.workingSetMB))
        .replace("{count}", String(result.processCount));
    } catch {
      memoryStatus.textContent = t("runtimeApplyFailed");
    }
  });
  panel.append(memoryButton, memoryStatus);

  appendSettingsSection(t("updates"));
  const updateSection = document.createElement("section");
  updateSection.className = "tool-card";
  const updateVersion = document.createElement("p");
  updateVersion.className = "settings-status";
  updateVersion.textContent = t("updateCurrentVersion").replace("{version}", "—");

  const updateStatus = document.createElement("p");
  updateStatus.className = "settings-status";
  updateStatus.textContent = window.veltorRuntime?.getAppVersion
    ? t("updateReadyToCheck")
    : t("updateUnsupported");

  const checkUpdatesButton = document.createElement("button");
  checkUpdatesButton.type = "button";
  checkUpdatesButton.className = "panel-action settings-wide-action";
  checkUpdatesButton.textContent = t("updateCheckButton");
  checkUpdatesButton.disabled = !window.veltorRuntime?.checkForUpdates;

  const downloadUpdateButton = document.createElement("button");
  downloadUpdateButton.type = "button";
  downloadUpdateButton.className = "panel-action settings-wide-action";
  downloadUpdateButton.textContent = t("updateDownloadButton");
  downloadUpdateButton.hidden = true;

  const installUpdateButton = document.createElement("button");
  installUpdateButton.type = "button";
  installUpdateButton.className = "panel-action settings-wide-action";
  installUpdateButton.textContent = t("updateInstallButton");
  installUpdateButton.hidden = true;

  updatePanelElements = {
    status: updateStatus,
    checkButton: checkUpdatesButton,
    downloadButton: downloadUpdateButton,
    installButton: installUpdateButton
  };
  if (lastUpdateEvent.status !== "idle") handleUpdateEvent(lastUpdateEvent);

  checkUpdatesButton.addEventListener("click", async () => {
    if (!window.veltorRuntime?.checkForUpdates) return;
    handleUpdateEvent({ status: "checking" });
    try {
      const result = await window.veltorRuntime.checkForUpdates();
      if (result?.supported === false) handleUpdateEvent({ status: "unsupported" });
      else if (result?.busy) updateStatus.textContent = t("updateChecking");
    } catch (error) {
      handleUpdateEvent({ status: "error", message: error.message });
    }
  });

  downloadUpdateButton.addEventListener("click", async () => {
    if (!window.veltorRuntime?.downloadUpdate) return;
    handleUpdateEvent({ status: "download-starting" });
    try {
      await window.veltorRuntime.downloadUpdate();
    } catch (error) {
      handleUpdateEvent({ status: "error", message: error.message });
    }
  });

  installUpdateButton.addEventListener("click", async () => {
    if (!window.veltorRuntime?.installUpdate) return;
    installUpdateButton.disabled = true;
    try {
      await window.veltorRuntime.installUpdate();
    } catch (error) {
      handleUpdateEvent({ status: "error", message: error.message });
    }
  });

  updateSection.append(
    updateVersion,
    checkUpdatesButton,
    downloadUpdateButton,
    installUpdateButton,
    updateStatus
  );
  panel.append(updateSection);

  if (window.veltorRuntime?.getAppVersion) {
    window.veltorRuntime.getAppVersion().then((info) => {
      updateVersion.textContent = t("updateCurrentVersion")
        .replace("{version}", String(info?.version || "—"));
      if (!info?.supported) {
        handleUpdateEvent({ status: "unsupported" });
      }
    }).catch(() => {
      updateStatus.textContent = t("updateUnsupported");
      checkUpdatesButton.disabled = true;
    });
  }

  const version = document.createElement("p");
  version.className = "settings-status";
  version.textContent = t("version") + " · " + t("engine");
  panel.append(version);

  const languageLabel = document.createElement("div");
  languageLabel.className = "panel-item language-label";
  languageLabel.textContent = t("chooseLanguage");
  panel.append(languageLabel);

  const languageChoices = document.createElement("div");
  languageChoices.className = "settings-language-options";
  [["ru", "Русский"], ["en", "English"]].forEach(([code, label]) => {
    const choice = document.createElement("button");
    choice.type = "button";
    choice.textContent = label;
    choice.className = "settings-language-button" + (getLanguage() === code ? " selected" : "");
    choice.addEventListener("click", () => {
      setLanguage(code);
      renderTabs();
      openPanel("settings");
      setStatus(t("languageChanged"));
    });
    languageChoices.append(choice);
  });
  panel.append(languageChoices);

  appendSettingsSection(t("keyboardShortcuts"));
  const shortcutsHelp = document.createElement("p");
  shortcutsHelp.className = "settings-status";
  shortcutsHelp.textContent = t("keyboardShortcutsHelp");
  panel.append(shortcutsHelp);
}

function renderProtectionContent() {
  const intro = document.createElement("p");
  intro.className = "settings-status";
  intro.textContent = t("protectionIntro");
  panel.append(intro);

  const report = activeTab()?.securityReport;
  if (report && report.status !== "unknown") {
    const notice = createSecurityNotice(report);
    if (notice) panel.append(notice);
  } else {
    const empty = document.createElement("p");
    empty.className = "panel-item";
    empty.textContent = t("securityNoPage");
    panel.append(empty);
  }

  const section = document.createElement("section");
  section.className = "tool-card";
  const title = document.createElement("h3");
  title.textContent = t("defenderScanTitle");
  const description = document.createElement("p");
  description.className = "settings-status";
  description.textContent = t("defenderScanHelp");
  const scanButton = document.createElement("button");
  scanButton.type = "button";
  scanButton.className = "panel-action settings-wide-action";
  scanButton.textContent = t("defenderScanButton");
  scanButton.disabled = !window.veltorRuntime?.scanFileWithDefender;
  const scanStatus = document.createElement("p");
  scanStatus.className = "settings-status";
  scanStatus.textContent = scanButton.disabled ? t("desktopOnly") : "";
  const scanOutput = document.createElement("pre");
  scanOutput.className = "settings-status";
  scanOutput.hidden = true;
  scanButton.addEventListener("click", async () => {
    scanButton.disabled = true;
    scanStatus.textContent = t("defenderScanStarting");
    try {
      const result = await window.veltorRuntime.scanFileWithDefender();
      if (result.cancelled) {
        scanStatus.textContent = t("defenderScanCancelled");
      } else {
        const statusKey = result.status === "review"
          ? "defenderScanReview"
          : "defenderScanCompleted";
        scanStatus.textContent = t(statusKey).replace("{file}", result.fileName);
        scanOutput.textContent = result.output || "";
        scanOutput.hidden = !result.output;
      }
    } catch (error) {
      scanStatus.textContent = t("defenderScanError") + " " + error.message;
    } finally {
      scanButton.disabled = false;
    }
  });
  section.append(title, description, scanButton, scanStatus, scanOutput);
  panel.append(section);
}

function renderToolsContent() {
  const english = document.documentElement.lang === "en";
  const section = document.createElement("section");
  section.className = "tool-card";
  const calcTitle = document.createElement("h3");
  calcTitle.textContent = english ? "Quick calculator" : "Быстрый калькулятор";
  section.append(calcTitle);

  const first = document.createElement("input");
  first.type = "number";
  first.step = "any";
  first.placeholder = english ? "First number" : "Первое число";
  first.className = "tool-input";
  first.setAttribute("aria-label", first.placeholder);

  const operator = document.createElement("select");
  operator.className = "tool-input tool-operator";
  [["+", "+"], ["-", "−"], ["*", "×"], ["/", "÷"]].forEach(([value, label]) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    operator.append(option);
  });

  const second = document.createElement("input");
  second.type = "number";
  second.step = "any";
  second.placeholder = english ? "Second number" : "Второе число";
  second.className = "tool-input";
  second.setAttribute("aria-label", second.placeholder);

  const calculate = document.createElement("button");
  calculate.type = "button";
  calculate.className = "panel-action";
  calculate.textContent = english ? "Calculate" : "Посчитать";

  const result = document.createElement("output");
  result.className = "tool-result";
  result.textContent = english ? "Result will appear here" : "Здесь появится результат";
  calculate.addEventListener("click", () => {
    const a = Number(first.value);
    const b = Number(second.value);
    if (!first.value.trim() || !second.value.trim() || !Number.isFinite(a) || !Number.isFinite(b)) {
      result.textContent = english ? "Enter two valid numbers." : "Введите два корректных числа.";
      return;
    }
    if (operator.value === "/" && b === 0) {
      result.textContent = english ? "Division by zero is undefined." : "На ноль делить нельзя.";
      return;
    }
    const value = operator.value === "+" ? a + b :
      operator.value === "-" ? a - b :
      operator.value === "*" ? a * b : a / b;
    result.textContent = "= " + String(Number(value.toPrecision(12)));
  });
  section.append(first, operator, second, calculate, result);
  panel.append(section);

  const notes = document.createElement("section");
  notes.className = "tool-card";
  const notesTitle = document.createElement("h3");
  notesTitle.textContent = english ? "Quick notes" : "Быстрые заметки";
  const area = document.createElement("textarea");
  area.className = "tool-notes";
  area.rows = 5;
  area.maxLength = 16384;
  area.placeholder = english ? "Write something to remember…" : "Запишите то, что нужно запомнить…";
  try { area.value = (localStorage.getItem("veltor.quickNotes") || "").slice(0, 16384); } catch {}
  const save = document.createElement("button");
  save.type = "button";
  save.className = "panel-action";
  save.textContent = english ? "Save note" : "Сохранить заметку";
  save.addEventListener("click", () => {
    try {
      localStorage.setItem("veltor.quickNotes", area.value);
      setStatus(english ? "Note saved on this device." : "Заметка сохранена на этом устройстве.");
    } catch {
      setStatus(english ? "Could not save the note." : "Не удалось сохранить заметку.");
    }
  });
  notes.append(notesTitle, area, save);
  panel.append(notes);
}

function openPanel(kind) {
  panel.hidden = false;
  window.veltorRuntime?.setWebsiteActive(activeTab()?.id ?? null, false).catch(() => {});
  panel.replaceChildren();

  const header = document.createElement("div");
  header.className = "panel-header";

  const heading = document.createElement("h2");
  heading.textContent =
    kind === "settings" ? t("settingsTitle") :
    kind === "security" ? t("protection") :
    kind === "tools" ? t("tools") :
    kind === "bookmarks" ? t("bookmarks") : t("history");

  const close = document.createElement("button");
  close.type = "button";
  close.className = "panel-close";
  close.textContent = "×";
  close.setAttribute("aria-label", t("closePanel"));
  close.addEventListener("click", () => { panel.hidden = true; showActive(); });

  header.append(heading, close);
  panel.append(header);

  if (kind === "settings") {
    renderSettingsContent();
    return;
  }
  if (kind === "tools") {
    renderToolsContent();
    return;
  }
  if (kind === "security") {
    renderProtectionContent();
    return;
  }

  const items = kind === "bookmarks" ?
    storage.getBookmarks() : storage.getHistory();

  if (!items.length) {
    const empty = document.createElement("p");
    empty.className = "panel-item";
    empty.textContent = t("empty");
    panel.append(empty);
    return;
  }

  items.slice().reverse().forEach((item) => {
    panel.append(createPanelItem(item, kind));
  });

  if (kind === "history") {
    const clear = document.createElement("button");
    clear.type = "button";
    clear.className = "panel-action";
    clear.textContent = t("clearHistory");
    clear.addEventListener("click", () => {
      storage.clearHistory();
      openPanel("history");
      setStatus(t("historyCleared"));
    });
    panel.append(clear);
  }
}

document.addEventListener("keydown", (event) => {
  handleBrowserShortcut(event, {
    focusAddress: () => {
      address.focus();
      address.select();
    },
    newTab: () => {
      createTab();
      address.focus();
    },
    closeTab: () => closeTab(activeTab()),
    reload: reloadActive,
    back: goBack,
    forward: goForward
  });

  if (event.key === "Escape" && !panel.hidden) {
    panel.hidden = true;
    showActive();
  }
});

if (window.veltorRuntime?.onWebsiteEvent) {
  window.veltorRuntime.onWebsiteEvent((payload) => {
    if (!payload || !Number.isSafeInteger(payload.tabId)) return;
    const tab = state.tabs.find((item) => item.id === payload.tabId);
    if (!tab) return;

    if (payload.type === "navigate" && typeof payload.url === "string") {
      const previousUrl = tab.url;
      if (payload.url !== previousUrl) {
        if (tab.nativeNavigationPending) tab.replaceCurrent(payload.url);
        else tab.push(payload.url);
      } else if (tab.nativeNavigationPending) {
        tab.replaceCurrent(payload.url);
      }
      tab.url = payload.url;
      tab.nativeWebsite = true;
      tab.nativeNavigationPending = false;
      const requestedRecord = tab.pendingRecord;
      const shouldRecord = requestedRecord === true ||
        (requestedRecord === null && payload.url !== previousUrl);
      tab.pendingRecord = null;
      tab.securityReport = scanPageSource("", payload.url);
      if (shouldRecord && payload.url) {
        storage.addHistory({
          url: payload.url,
          title: tab.title || new URL(payload.url).hostname,
          visitedAt: Date.now()
        });
      }
      if (activeTab() === tab) {
        address.value = tab.url;
        $("security-indicator").textContent = tab.url.startsWith("https:") ? "◆" : "◇";
      }
      renderTabs();
      return;
    }

    if (payload.type === "title" && typeof payload.title === "string" && payload.title) {
      tab.title = payload.title.slice(0, 128);
      renderTabs();
      return;
    }

    if (payload.type === "favicon" && typeof payload.favicon === "string") {
      tab.favicon = payload.favicon;
      renderTabs();
      return;
    }

    if (payload.type === "loading") {
      if (activeTab() === tab && payload.loading) setStatus(t("loading"));
      return;
    }

    if (payload.type === "load-error") {
      tab.title = t("pageUnavailable");
      if (activeTab() === tab) {
        setStatus(String(payload.errorDescription || t("loadError")));
        renderTabs();
      }
      return;
    }

    if (payload.type === "process-error" && activeTab() === tab) {
      setStatus("Вкладка завершила работу. Перезагрузите её.");
      return;
    }

    if (payload.type === "blocked-navigation" && activeTab() === tab) {
      setStatus("Veltor заблокировал неподдерживаемый протокол адреса.");
    }

    if (payload.type === "shortcut") {
      if (payload.action === "focus-address") {
        address.focus();
        address.select();
      } else if (payload.action === "new-tab") {
        createTab();
        address.focus();
      } else if (payload.action === "close-tab") {
        closeTab(activeTab());
      } else if (payload.action === "reload") {
        reloadActive();
      } else if (payload.action === "back") {
        goBack();
      } else if (payload.action === "forward") {
        goForward();
      }
      return;
    }

    if (payload.type === "new-tab" && typeof payload.url === "string") {
      if (createTab()) void navigate(payload.url);
    }
  });
}

state.newTab();
applyPreferences();
renderTabs();
showActive();
applyTranslations();

const pageArea = document.querySelector(".page-area");
function syncWebsiteBounds() {
  if (!window.veltorRuntime?.setWebsiteBounds || !pageArea) return;
  const bounds = pageArea.getBoundingClientRect();
  window.veltorRuntime.setWebsiteBounds({
    x: bounds.left,
    y: bounds.top,
    width: bounds.width,
    height: bounds.height
  }).catch(() => {});
}
if (pageArea && typeof ResizeObserver !== "undefined") {
  new ResizeObserver(syncWebsiteBounds).observe(pageArea);
}
window.addEventListener("resize", syncWebsiteBounds);
syncWebsiteBounds();

const languageSetup = $("language-setup");
let pendingLanguage = getLanguage() || "ru";
if (!getLanguage()) languageSetup.hidden = false;

document.querySelectorAll("[data-language-choice]").forEach((button) => {
  button.addEventListener("click", () => {
    pendingLanguage = button.dataset.languageChoice;
    document.querySelectorAll("[data-language-choice]").forEach((item) => {
      item.classList.toggle("selected", item === button);
    });
  });
});

$("language-continue").addEventListener("click", () => {
  setLanguage(pendingLanguage);
  languageSetup.hidden = true;
  setStatus(t("ready"));
});

if (getLanguage()) setLanguage(getLanguage());
else {
  document.querySelector('[data-language-choice="ru"]')?.classList.add("selected");
}

if (window.veltorRuntime) {
  window.veltorRuntime.setWebRTCProtection(preferences.get("protectWebRTC"))
    .catch(() => setStatus(t("runtimeApplyFailed")));
  window.veltorRuntime.setPerformanceMode(preferences.get("memoryMode"))
    .catch(() => setStatus(t("runtimeApplyFailed")));
}
