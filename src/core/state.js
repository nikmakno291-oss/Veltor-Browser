let nextId = 1;

export class TabState {
  constructor() {
    this.id = nextId++;
    this.url = "";
    this.title = "Новая вкладка";
    this.document = null;
    this.entries = [];
    this.index = -1;
    this.requestId = 0;
    this.abortController = null;
    this.runtimeRequestId = null;
    this.securityReport = null;
    this.nativeWebsite = false;
    this.nativeNavigationPending = false;
    this.pendingRecord = null;
    this.lastRecordedURL = "";
    this.favicon = "";
  }

  push(url) {
    if (this.entries[this.index] === url) return;
    this.entries = this.entries.slice(0, this.index + 1);
    this.entries.push(url);
    this.index = this.entries.length - 1;
  }

  replaceCurrent(url) {
    if (this.index < 0) return false;
    this.entries[this.index] = url;
    return true;
  }

  go(offset) {
    const target = this.index + offset;
    if (target < 0 || target >= this.entries.length) return null;
    this.index = target;
    return this.entries[target];
  }
}

export class BrowserState {
  constructor() {
    this.tabs = [];
    this.activeId = null;
  }

  get active() {
    return this.tabs.find((tab) => tab.id === this.activeId) || null;
  }

  newTab() {
    const tab = new TabState();
    this.tabs.push(tab);
    this.activeId = tab.id;
    return tab;
  }

  activate(id) {
    if (this.tabs.some((tab) => tab.id === id)) this.activeId = id;
  }

  close(id) {
    const closing = this.tabs.find((tab) => tab.id === id);
    if (closing) closing.requestId++;
    this.tabs = this.tabs.filter((tab) => tab.id !== id);
    if (this.activeId === id) this.activeId = this.tabs.at(-1)?.id ?? null;
    if (!this.active) this.newTab();
  }
}
