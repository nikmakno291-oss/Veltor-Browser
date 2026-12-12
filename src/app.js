import { createElementFromTree } from "./engine/renderer.js";
import { parseHTML } from "./engine/html-parser.js";
import { parseCSS, applyStyles } from "./engine/css-parser.js";
import { BrowserState } from "./core/state.js";
import { normalizeAddress } from "./core/url.js";
import { Storage } from "./core/storage.js";
import { t, getLanguage, setLanguage, applyTranslations } from "./core/i18n.js";

const state = new BrowserState();
const storage = new Storage();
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

function renderTabs() {
  tabsNode.replaceChildren();

  state.tabs.forEach((tab) => {
    const button = document.createElement("button");
    button.className = "tab" + (tab.id === state.activeId ? " active" : "");
    button.setAttribute("role", "tab");
    button.setAttribute("aria-selected", String(tab.id === state.activeId));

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
      state.close(tab.id);
      renderTabs();
      showActive();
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

function showActive() {
  const tab = activeTab();
  if (!tab) return;

  address.value = tab.url || "";
  if (tab.document) {
    welcome.hidden = true;
    page.hidden = false;
    page.replaceChildren(tab.document.cloneNode(true));
  } else {
    welcome.hidden = false;
    page.hidden = true;
  }

  $("security-indicator").textContent =
    tab.url && tab.url.startsWith("https:") ? "◆" : "◇";
}

function updateVisibleTab(tab, message) {
  renderTabs();
  if (activeTab() !== tab) return;
  showActive();
  if (message) setStatus(message);
}

async function navigate(raw, { record = true, history = "push" } = {}) {
  const url = normalizeAddress(raw);
  if (!url) {
    setStatus(t("enterAddress"));
    return;
  }

  const tab = activeTab();
  if (!tab) return;

  const requestId = ++tab.requestId;
  tab.url = url;
  if (history === "push") tab.push(url);
  tab.title = t("loading");
  tab.document = null;

  updateVisibleTab(tab, t("loadingUrl") + url);

  try {
    const response = await fetch(url, {
      redirect: "follow",
      credentials: "omit"
    });

    if (!response.ok) throw new Error("HTTP " + response.status);

    const type = response.headers.get("content-type") || "";
    if (!type.includes("text/html") && !type.includes("text/plain")) {
      throw new Error(t("unsupportedType"));
    }

    const source = await response.text();
    if (requestId !== tab.requestId) return;

    const tree = parseHTML(source);
    const styles = parseCSS(extractInlineCSS(tree));
    applyStyles(tree, styles);

    tab.document = createElementFromTree(tree);
    tab.title = tree.title || new URL(url).hostname;

    if (record) {
      storage.addHistory({
        url,
        title: tab.title,
        visitedAt: Date.now()
      });
    }

    updateVisibleTab(tab, t("pageProcessed"));
  } catch (error) {
    if (requestId !== tab.requestId) return;

    const message = document.createElement("section");
    const heading = document.createElement("h2");
    heading.textContent = t("pageUnavailable");

    const detail = document.createElement("p");
    detail.textContent = error.message;

    const hint = document.createElement("p");
    hint.textContent =
      t("corsHint");

    message.append(heading, detail, hint);
    tab.document = message;
    tab.title = t("pageUnavailable");
    updateVisibleTab(tab, t("loadError"));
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
  navigate(value);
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
  state.newTab();
  renderTabs();
  showActive();
  address.focus();
});

$("back").addEventListener("click", () => {
  const tab = activeTab();
  const previous = tab?.go(-1);
  if (previous) navigate(previous, { record: false, history: "none" });
});

$("forward").addEventListener("click", () => {
  const tab = activeTab();
  const next = tab?.go(1);
  if (next) navigate(next, { record: false, history: "none" });
});

$("reload").addEventListener("click", () => {
  if (activeTab()?.url) {
    navigate(activeTab().url, { record: false, history: "none" });
  }
});

$("home").addEventListener("click", () => {
  const tab = activeTab();
  if (!tab) return;
  tab.requestId++;
  tab.url = "";
  tab.title = t("newTab");
  tab.document = null;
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

document.querySelectorAll("[data-url]").forEach((button) => {
  button.addEventListener("click", () => navigate(button.dataset.url));
});

document.querySelectorAll("[data-panel]").forEach((button) => {
  button.addEventListener("click", () => openPanel(button.dataset.panel));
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

function openPanel(kind) {
  panel.hidden = false;
  panel.replaceChildren();

  const header = document.createElement("div");
  header.className = "panel-header";

  const heading = document.createElement("h2");
  heading.textContent =
    kind === "settings" ? t("settingsTitle") :
    kind === "bookmarks" ? t("bookmarks") : t("history");

  const close = document.createElement("button");
  close.type = "button";
  close.className = "panel-close";
  close.textContent = "×";
  close.setAttribute("aria-label", t("closePanel"));
  close.addEventListener("click", () => { panel.hidden = true; });

  header.append(heading, close);
  panel.append(header);

  if (kind === "settings") {
    [
      t("version"),
      t("engine"),
      t("scripts"),
      t("network"),
      t("privacy")
    ].forEach((value) => {
      const row = document.createElement("div");
      row.className = "panel-item";
      row.textContent = value;
      panel.append(row);
    });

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
        openPanel("settings");
        setStatus(t("languageChanged"));
      });
      languageChoices.append(choice);
    });
    panel.append(languageChoices);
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
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "l") {
    event.preventDefault();
    address.focus();
    address.select();
  }

  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "t") {
    event.preventDefault();
    state.newTab();
    renderTabs();
    showActive();
  }

  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "w") {
    event.preventDefault();
    const tab = activeTab();
    if (tab) {
      tab.requestId++;
      state.close(tab.id);
      renderTabs();
      showActive();
    }
  }

  if (event.key === "Escape") panel.hidden = true;
});

state.newTab();
renderTabs();
showActive();
applyTranslations();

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
