"use strict";

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("veltorRuntime", Object.freeze({
  navigateWebsite: (tabId, url) =>
    ipcRenderer.invoke("veltor:website:navigate", { tabId, url }),
  goBackWebsite: (tabId) => ipcRenderer.invoke("veltor:website:back", tabId),
  goForwardWebsite: (tabId) => ipcRenderer.invoke("veltor:website:forward", tabId),
  reloadWebsite: (tabId) => ipcRenderer.invoke("veltor:website:reload", tabId),
  setWebsiteActive: (tabId, visible) =>
    ipcRenderer.invoke("veltor:website:activate", { tabId, visible }),
  setWebsiteBounds: (bounds) => ipcRenderer.invoke("veltor:website:bounds", bounds),
  closeWebsiteTab: (tabId) => ipcRenderer.invoke("veltor:website:close-tab", tabId),
  onWebsiteEvent: (callback) => {
    if (typeof callback !== "function") return () => {};
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("veltor:website:event", listener);
    return () => ipcRenderer.removeListener("veltor:website:event", listener);
  },
  fetchPage: (url, maxBytes, requestId) =>
    ipcRenderer.invoke("veltor:page:fetch", { url, maxBytes, requestId }),
  cancelPageFetch: (requestId) => ipcRenderer.invoke("veltor:page:cancel", requestId),
  openExternal: (url) => ipcRenderer.invoke("veltor:external:open", url),
  getProxyState: () => ipcRenderer.invoke("veltor:proxy:get"),
  setProxy: (options) => ipcRenderer.invoke("veltor:proxy:set", options),
  setWebRTCProtection: (enabled) => ipcRenderer.invoke("veltor:privacy:webrtc", enabled),
  setPerformanceMode: (mode) => ipcRenderer.invoke("veltor:performance:set", mode),
  clearCache: () => ipcRenderer.invoke("veltor:cache:clear"),
  getMemoryInfo: () => ipcRenderer.invoke("veltor:memory:get"),
  getAppVersion: () => ipcRenderer.invoke("veltor:update:version"),
  checkForUpdates: () => ipcRenderer.invoke("veltor:update:check"),
  downloadUpdate: () => ipcRenderer.invoke("veltor:update:download"),
  installUpdate: () => ipcRenderer.invoke("veltor:update:install"),
  onUpdateEvent: (callback) => {
    if (typeof callback !== "function") return () => {};
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("veltor:update:event", listener);
    return () => ipcRenderer.removeListener("veltor:update:event", listener);
  },
  scanFileWithDefender: () => ipcRenderer.invoke("veltor:security:scan-file")
}));
