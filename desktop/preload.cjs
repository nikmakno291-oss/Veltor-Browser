"use strict";

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("veltorRuntime", Object.freeze({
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
  scanFileWithDefender: () => ipcRenderer.invoke("veltor:security:scan-file")
}));
