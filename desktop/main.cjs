"use strict";

const { app, BrowserWindow, WebContentsView, shell, ipcMain, session, dialog, net } = require("electron");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const fs = require("node:fs/promises");
const { execFile } = require("node:child_process");
const { normalizeProxyServer } = require("./proxy-config.cjs");
const { interpretDefenderExitCode } = require("./defender-result.cjs");
const { fetchPage } = require("./page-fetch.cjs");
const { normalizeWebsiteUrl } = require("./website-policy.cjs");
const { autoUpdater } = require("electron-updater");

const DEFAULT_RUNTIME_SETTINGS = {
  proxyEnabled: false,
  proxyServer: "",
  protectWebRTC: true
};

let runtimeSettings = { ...DEFAULT_RUNTIME_SETTINGS };
let settingsPath = "";
let mainWindow = null;
const activePageRequests = new Map();
const MAX_ACTIVE_PAGE_REQUESTS = 12;
const websiteViews = new Map();
let websiteSession = null;
let activeWebsiteTabId = null;
let activeWebsiteVisible = false;
let websiteBounds = { x: 190, y: 112, width: 800, height: 600 };
let updateAvailable = false;
let updateDownloaded = false;
let updateCheckActive = false;
let updateDownloadActive = false;

autoUpdater.autoDownload = false;
autoUpdater.autoInstallOnAppQuit = false;
autoUpdater.crossOriginHeaders = () => [];
// The app version itself is a prerelease, so electron-updater detects that channel automatically.
autoUpdater.allowDowngrade = false;
autoUpdater.logger = console;

function sendUpdateEvent(payload) {
  if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
    mainWindow.webContents.send("veltor:update:event", payload);
  }
}

autoUpdater.on("checking-for-update", () => {
  updateCheckActive = true;
  sendUpdateEvent({ status: "checking" });
});

autoUpdater.on("update-available", (info) => {
  updateAvailable = true;
  updateDownloaded = false;
  updateDownloadActive = false;
  updateCheckActive = false;
  sendUpdateEvent({
    status: "available",
    version: String(info?.version || "").slice(0, 64)
  });
});

autoUpdater.on("update-not-available", (info) => {
  updateAvailable = false;
  updateDownloaded = false;
  updateDownloadActive = false;
  updateCheckActive = false;
  sendUpdateEvent({
    status: "not-available",
    version: String(info?.version || app.getVersion()).slice(0, 64)
  });
});

autoUpdater.on("download-progress", (progress) => {
  const percent = Number(progress?.percent);
  sendUpdateEvent({
    status: "progress",
    percent: Number.isFinite(percent) ? Math.min(100, Math.max(0, percent)) : 0,
    transferred: Number.isFinite(progress?.transferred) ? progress.transferred : 0,
    total: Number.isFinite(progress?.total) ? progress.total : 0,
    bytesPerSecond: Number.isFinite(progress?.bytesPerSecond) ? progress.bytesPerSecond : 0
  });
});

autoUpdater.on("update-downloaded", (info) => {
  updateAvailable = true;
  updateDownloaded = true;
  updateDownloadActive = false;
  sendUpdateEvent({
    status: "downloaded",
    version: String(info?.version || "").slice(0, 64)
  });
});

autoUpdater.on("error", (error) => {
  updateCheckActive = false;
  updateDownloadActive = false;
  const message = String(error?.message || "Unknown updater error").slice(0, 500);
  sendUpdateEvent({ status: "error", message });
});

function isWebUrl(value) {
  if (typeof value !== "string" || value.length > 2048) return false;
  try {
    const url = new URL(value);
    if (url.username || url.password) return false;
    return ["https:", "http:", "mailto:"].includes(url.protocol);
  } catch {
    return false;
  }
}

function assertTrustedSender(event) {
  const expectedUrl = pathToFileURL(path.resolve(__dirname, "..", "index.html")).href;
  const frame = event.senderFrame;
  const isTrustedMainFrame =
    Boolean(mainWindow) &&
    !mainWindow.isDestroyed() &&
    event.sender === mainWindow.webContents &&
    frame === event.sender.mainFrame &&
    frame?.url === expectedUrl;

  if (!isTrustedMainFrame) {
    throw new Error("This action is available only from the Veltor interface.");
  }
}

async function loadRuntimeSettings() {
  settingsPath = path.join(app.getPath("userData"), "runtime-settings.json");
  try {
    const saved = JSON.parse(await fs.readFile(settingsPath, "utf8"));
    runtimeSettings = {
      proxyEnabled: saved.proxyEnabled === true,
      proxyServer: typeof saved.proxyServer === "string" ? saved.proxyServer : "",
      protectWebRTC: saved.protectWebRTC !== false
    };
    if (runtimeSettings.proxyEnabled) {
      runtimeSettings.proxyServer = normalizeProxyServer(runtimeSettings.proxyServer);
    }
  } catch {
    runtimeSettings = { ...DEFAULT_RUNTIME_SETTINGS };
  }
}

async function saveRuntimeSettings() {
  await fs.mkdir(path.dirname(settingsPath), { recursive: true });
  const temporaryPath = settingsPath + ".tmp";
  try {
    await fs.writeFile(temporaryPath, JSON.stringify(runtimeSettings, null, 2), "utf8");
    await fs.rename(temporaryPath, settingsPath);
  } catch (error) {
    await fs.rm(temporaryPath, { force: true }).catch(() => {});
    throw error;
  }
}

async function applyProxySettings() {
  const targets = [session.defaultSession, websiteSession].filter(Boolean);
  await Promise.all(targets.map(async (target) => {
    if (runtimeSettings.proxyEnabled && runtimeSettings.proxyServer) {
      await target.setProxy({
        mode: "fixed_servers",
        proxyRules: runtimeSettings.proxyServer,
        proxyBypassRules: "localhost;127.0.0.1;[::1]"
      });
    } else {
      await target.setProxy({ mode: "system" });
    }
    await target.closeAllConnections();
  }));
}

function applyWebRTCProtection(enabled) {
  const policy = enabled ? "disable_non_proxied_udp" : "default";
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.setWebRTCIPHandlingPolicy(policy);
  }
  for (const view of websiteViews.values()) {
    if (!view.webContents.isDestroyed()) {
      view.webContents.setWebRTCIPHandlingPolicy(policy);
    }
  }
}

function sendWebsiteEvent(tabId, payload) {
  if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
    mainWindow.webContents.send("veltor:website:event", { tabId, ...payload });
  }
}

function setActiveWebsiteView(tabId, visible) {
  activeWebsiteTabId = Number.isSafeInteger(tabId) && tabId > 0 ? tabId : null;
  activeWebsiteVisible = visible === true && activeWebsiteTabId !== null;

  for (const [id, view] of websiteViews) {
    const isActive = id === activeWebsiteTabId && activeWebsiteVisible;
    view.setVisible(isActive);
    if (isActive && websiteBounds.width > 0 && websiteBounds.height > 0) {
      view.setBounds(websiteBounds);
    }
  }
}

function createWebsiteView(tabId) {
  if (!websiteSession) throw new Error("Website session is not initialized.");
  if (!mainWindow || mainWindow.isDestroyed()) throw new Error("Veltor window is not available.");

  const view = new WebContentsView({
    webPreferences: {
      session: websiteSession,
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      autoplayPolicy: "document-user-activation-required"
    }
  });

  const contents = view.webContents;
  contents.setBackgroundThrottling(true);
  contents.on("before-input-event", (event, input) => {
    if (input.type !== "keyDown" || input.isAutoRepeat) return;
    const key = String(input.key || "").toLowerCase();
    const control = input.control === true || input.meta === true;
    let action = null;
    if (control && key === "l") action = "focus-address";
    else if (control && key === "t") action = "new-tab";
    else if (control && key === "w") action = "close-tab";
    else if (control && key === "r") action = "reload";
    else if (input.alt && key === "arrowleft") action = "back";
    else if (input.alt && key === "arrowright") action = "forward";
    else if (key === "f5") action = "reload";
    if (action) {
      event.preventDefault();
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.focus();
      sendWebsiteEvent(tabId, { type: "shortcut", action });
    }
  });
  contents.setWindowOpenHandler(({ url }) => {
    const safeUrl = normalizeWebsiteUrl(url);
    if (safeUrl) sendWebsiteEvent(tabId, { type: "new-tab", url: safeUrl });
    return { action: "deny" };
  });
  contents.on("will-attach-webview", (event) => event.preventDefault());
  contents.on("will-navigate", (event, targetUrl) => {
    if (!normalizeWebsiteUrl(targetUrl)) {
      event.preventDefault();
      sendWebsiteEvent(tabId, { type: "blocked-navigation" });
    }
  });
  contents.on("will-redirect", (event, targetUrl) => {
    if (!normalizeWebsiteUrl(targetUrl)) {
      event.preventDefault();
      sendWebsiteEvent(tabId, { type: "blocked-navigation" });
    }
  });
  contents.on("did-navigate", (_event, url) => {
    sendWebsiteEvent(tabId, { type: "navigate", url });
  });
  contents.on("did-navigate-in-page", (_event, url, isMainFrame) => {
    if (isMainFrame) sendWebsiteEvent(tabId, { type: "navigate", url, inPage: true });
  });
  contents.on("page-title-updated", (_event, title) => {
    sendWebsiteEvent(tabId, { type: "title", title: String(title || "").slice(0, 256) });
  });
  contents.on("page-favicon-updated", (_event, favicons) => {
    const favicon = Array.isArray(favicons)
      ? favicons.find((value) => typeof value === "string" && value.startsWith("https://"))
      : null;
    if (favicon) sendWebsiteEvent(tabId, { type: "favicon", favicon });
  });
  contents.on("did-start-loading", () => sendWebsiteEvent(tabId, { type: "loading", loading: true }));
  contents.on("did-stop-loading", () => sendWebsiteEvent(tabId, { type: "loading", loading: false }));
  contents.on("did-fail-load", (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    if (isMainFrame && errorCode !== -3) {
      sendWebsiteEvent(tabId, {
        type: "load-error",
        errorCode,
        errorDescription: String(errorDescription || "Website could not be loaded").slice(0, 300),
        url: normalizeWebsiteUrl(validatedURL) || ""
      });
    }
  });
  contents.on("render-process-gone", (_event, details) => {
    sendWebsiteEvent(tabId, {
      type: "process-error",
      reason: String(details?.reason || "unknown").slice(0, 80)
    });
  });

  mainWindow.contentView.addChildView(view);
  view.setVisible(false);
  if (websiteBounds.width > 0 && websiteBounds.height > 0) view.setBounds(websiteBounds);
  contents.setWebRTCIPHandlingPolicy(runtimeSettings.protectWebRTC
    ? "disable_non_proxied_udp"
    : "default");
  websiteViews.set(tabId, view);
  setActiveWebsiteView(activeWebsiteTabId, activeWebsiteVisible);
  return view;
}

function getWebsiteView(tabId) {
  if (!Number.isSafeInteger(tabId) || tabId < 1) throw new Error("Invalid website tab identifier.");
  return websiteViews.get(tabId) || createWebsiteView(tabId);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: "#0b1020",
    title: "Veltor Browser",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      webviewTag: false,
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false
    }
  });

  mainWindow.webContents.setBackgroundThrottling(true);
  applyWebRTCProtection(runtimeSettings.protectWebRTC);
  mainWindow.webContents.on("will-attach-webview", (event) => event.preventDefault());
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isWebUrl(url)) void shell.openExternal(url).catch(() => {});
    return { action: "deny" };
  });
  mainWindow.webContents.on("will-navigate", (event, targetUrl) => {
    if (targetUrl !== mainWindow.webContents.getURL()) {
      event.preventDefault();
      if (isWebUrl(targetUrl)) void shell.openExternal(targetUrl).catch(() => {});
    }
  });
  mainWindow.on("closed", () => {
    for (const controller of activePageRequests.values()) controller.abort();
    activePageRequests.clear();
    for (const view of websiteViews.values()) {
      if (!view.webContents.isDestroyed()) view.webContents.close({ waitForBeforeUnload: false });
    }
    websiteViews.clear();
    activeWebsiteTabId = null;
    activeWebsiteVisible = false;
    mainWindow = null;
  });
  mainWindow.loadFile(path.join(__dirname, "..", "index.html"));
}

ipcMain.handle("veltor:website:navigate", async (event, options = {}) => {
  assertTrustedSender(event);
  if (!options || typeof options !== "object" || Array.isArray(options)) {
    throw new Error("Invalid website navigation request.");
  }
  const url = normalizeWebsiteUrl(options.url);
  if (!url) throw new Error("Only valid HTTP and HTTPS website addresses can be opened.");
  const view = getWebsiteView(options.tabId);
  await view.webContents.loadURL(url);
  view.webContents.focus();
  return { url: view.webContents.getURL(), title: view.webContents.getTitle() };
});

ipcMain.handle("veltor:website:back", (event, tabId) => {
  assertTrustedSender(event);
  const view = websiteViews.get(tabId);
  if (!view || view.webContents.isDestroyed()) return { wentBack: false };
  const wentBack = view.webContents.canGoBack();
  if (wentBack) {
    view.webContents.goBack();
    view.webContents.focus();
  }
  return { wentBack };
});

ipcMain.handle("veltor:website:forward", (event, tabId) => {
  assertTrustedSender(event);
  const view = websiteViews.get(tabId);
  if (!view || view.webContents.isDestroyed()) return { wentForward: false };
  const wentForward = view.webContents.canGoForward();
  if (wentForward) {
    view.webContents.goForward();
    view.webContents.focus();
  }
  return { wentForward };
});

ipcMain.handle("veltor:website:reload", (event, tabId) => {
  assertTrustedSender(event);
  const view = websiteViews.get(tabId);
  if (!view || view.webContents.isDestroyed()) return { reloaded: false };
  view.webContents.reload();
  view.webContents.focus();
  return { reloaded: true };
});

ipcMain.handle("veltor:website:activate", (event, options = {}) => {
  assertTrustedSender(event);
  const tabId = options?.tabId === null ? null : options?.tabId;
  if (tabId !== null && (!Number.isSafeInteger(tabId) || tabId < 1)) {
    throw new Error("Invalid active website tab.");
  }
  setActiveWebsiteView(tabId, options?.visible === true);
  const activeView = activeWebsiteTabId === null
    ? null
    : websiteViews.get(activeWebsiteTabId);
  if (activeWebsiteVisible && activeView && !activeView.webContents.isDestroyed()) {
    activeView.webContents.focus();
  } else if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.focus();
  }
  return { active: activeWebsiteTabId, visible: activeWebsiteVisible };
});

ipcMain.handle("veltor:website:bounds", (event, bounds = {}) => {
  assertTrustedSender(event);
  if (!mainWindow || mainWindow.isDestroyed()) return { updated: false };
  const values = ["x", "y", "width", "height"].map((key) => Number(bounds[key]));
  if (!values.every(Number.isFinite)) throw new Error("Invalid website view bounds.");
  const [x, y, width, height] = values.map(Math.round);
  const size = mainWindow.getContentSize();
  const safeX = Math.max(0, Math.min(size[0], x));
  const safeY = Math.max(0, Math.min(size[1], y));
  websiteBounds = {
    x: safeX,
    y: safeY,
    width: Math.max(0, Math.min(size[0] - safeX, width)),
    height: Math.max(0, Math.min(size[1] - safeY, height))
  };
  for (const view of websiteViews.values()) {
    if (websiteBounds.width > 0 && websiteBounds.height > 0) view.setBounds(websiteBounds);
    else view.setVisible(false);
  }
  setActiveWebsiteView(activeWebsiteTabId, activeWebsiteVisible);
  return { updated: true };
});

ipcMain.handle("veltor:website:close-tab", (event, tabId) => {
  assertTrustedSender(event);
  const view = websiteViews.get(tabId);
  if (!view) return { closed: false };
  websiteViews.delete(tabId);
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.contentView.removeChildView(view);
  if (!view.webContents.isDestroyed()) view.webContents.close({ waitForBeforeUnload: false });
  if (activeWebsiteTabId === tabId) {
    activeWebsiteTabId = null;
    activeWebsiteVisible = false;
  }
  return { closed: true };
});

ipcMain.handle("veltor:page:fetch", async (event, options = {}) => {
  assertTrustedSender(event);
  if (!options || typeof options !== "object" ||
      typeof options.requestId !== "string" ||
      options.requestId.length < 1 || options.requestId.length > 128) {
    throw new Error("Invalid page request identifier.");
  }
  if (activePageRequests.has(options.requestId)) {
    throw new Error("A page request with this identifier is already active.");
  }
  if (activePageRequests.size >= MAX_ACTIVE_PAGE_REQUESTS) {
    throw new Error("Too many page requests are already active. Close or finish another tab.");
  }

  const controller = new AbortController();
  activePageRequests.set(options.requestId, controller);
  const timeoutId = setTimeout(() => controller.abort(), 30000);

  try {
    return await fetchPage(net, options.url, options.maxBytes, { signal: controller.signal });
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error("The page request timed out or was cancelled.");
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
    if (activePageRequests.get(options.requestId) === controller) {
      activePageRequests.delete(options.requestId);
    }
  }
});

ipcMain.handle("veltor:page:cancel", (event, requestId) => {
  assertTrustedSender(event);
  if (typeof requestId !== "string" || requestId.length > 128) {
    throw new Error("Invalid page request identifier.");
  }
  const controller = activePageRequests.get(requestId);
  if (!controller) return { cancelled: false };
  controller.abort();
  return { cancelled: true };
});

ipcMain.handle("veltor:external:open", async (event, target) => {
  assertTrustedSender(event);
  if (!isWebUrl(target)) throw new Error("Only HTTP and HTTPS links can be opened externally.");
  await shell.openExternal(target);
  return { opened: true };
});

ipcMain.handle("veltor:proxy:get", (event) => {
  assertTrustedSender(event);
  return { enabled: runtimeSettings.proxyEnabled, server: runtimeSettings.proxyServer };
});

ipcMain.handle("veltor:proxy:set", async (event, options = {}) => {
  assertTrustedSender(event);
  if (!options || typeof options !== "object" || Array.isArray(options)) {
    throw new Error("Invalid proxy settings.");
  }
  const enabled = options.enabled === true;
  const server = enabled ? normalizeProxyServer(options.server) : "";
  const previous = { ...runtimeSettings };
  runtimeSettings = { ...runtimeSettings, proxyEnabled: enabled, proxyServer: server };
  try {
    await applyProxySettings();
    await saveRuntimeSettings();
  } catch (error) {
    runtimeSettings = previous;
    await applyProxySettings().catch(() => {});
    throw error;
  }
  return { enabled, server };
});

ipcMain.handle("veltor:privacy:webrtc", async (event, enabled) => {
  assertTrustedSender(event);
  const previous = runtimeSettings.protectWebRTC;
  runtimeSettings.protectWebRTC = enabled !== false;
  try {
    applyWebRTCProtection(runtimeSettings.protectWebRTC);
    await saveRuntimeSettings();
  } catch (error) {
    runtimeSettings.protectWebRTC = previous;
    applyWebRTCProtection(previous);
    throw error;
  }
  return { enabled: runtimeSettings.protectWebRTC };
});

ipcMain.handle("veltor:performance:set", (event, mode) => {
  assertTrustedSender(event);
  const safeMode = ["low", "balanced", "performance"].includes(mode) ? mode : "balanced";
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.setBackgroundThrottling(true);
    mainWindow.webContents.setImageAnimationPolicy(safeMode === "low" ? "noAnimation" : "animate");
  }
  for (const view of websiteViews.values()) {
    if (!view.webContents.isDestroyed()) {
      view.webContents.setBackgroundThrottling(true);
      view.webContents.setImageAnimationPolicy(safeMode === "low" ? "noAnimation" : "animate");
    }
  }
  return { mode: safeMode };
});

ipcMain.handle("veltor:cache:clear", async (event) => {
  assertTrustedSender(event);
  await session.defaultSession.clearCache();
  if (websiteSession) await websiteSession.clearCache();
  return { cleared: true };
});

async function findDefenderExecutable() {
  const programData = process.env.ProgramData || "C:\\ProgramData";
  const programFiles = process.env.ProgramFiles || "C:\\Program Files";
  const platformDirectory = path.join(
    programData, "Microsoft", "Windows Defender", "Platform"
  );
  const candidates = [];

  try {
    const entries = await fs.readdir(platformDirectory, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory()) {
        candidates.push(path.join(platformDirectory, entry.name, "MpCmdRun.exe"));
      }
    }
  } catch {
    // Older Windows Defender installations may use the fixed Program Files path.
  }

  candidates.push(path.join(programFiles, "Windows Defender", "MpCmdRun.exe"));
  candidates.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));

  for (const candidate of candidates) {
    try {
      await fs.access(candidate);
      return candidate;
    } catch {
      // Try the next known Defender location.
    }
  }
  return null;
}

function executeDefenderScan(executable, targetPath) {
  return new Promise((resolve, reject) => {
    execFile(
      executable,
      ["-Scan", "-ScanType", "3", "-File", targetPath],
      { windowsHide: true, timeout: 10 * 60 * 1000, maxBuffer: 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error?.killed) {
          reject(new Error("Microsoft Defender scan timed out."));
          return;
        }

        const exitCode = error
          ? (Number.isInteger(error.code) ? error.code : null)
          : 0;
        const status = interpretDefenderExitCode(exitCode);
        const output = String(stdout || stderr || "").slice(0, 4000);

        if (status === "failed") {
          reject(new Error(stderr || error?.message || "Microsoft Defender scan failed."));
          return;
        }

        resolve({
          status,
          output: output || (status === "review"
            ? "Microsoft Defender returned exit code 2. Review the scan details in Windows Security."
            : "Microsoft Defender scan process completed.")
        });
      }
    );
  });
}

ipcMain.handle("veltor:security:scan-file", async (event) => {
  assertTrustedSender(event);
  if (process.platform !== "win32") {
    throw new Error("Windows Defender file scanning is available only on Windows.");
  }

  const selection = await dialog.showOpenDialog(mainWindow, {
    title: "Select a file to scan with Microsoft Defender",
    properties: ["openFile"]
  });
  if (selection.canceled || !selection.filePaths[0]) {
    return { cancelled: true };
  }

  const targetPath = selection.filePaths[0];
  const executable = await findDefenderExecutable();
  if (!executable) {
    throw new Error("Microsoft Defender command-line scanner was not found on this PC.");
  }

  const scan = await executeDefenderScan(executable, targetPath);
  return {
    cancelled: false,
    fileName: path.basename(targetPath),
    status: scan.status,
    output: scan.output,
    message: scan.status === "review"
      ? "The scan needs review. Open Windows Security → Protection history."
      : "The scan process completed. Review Windows Security for details."
  };
});

ipcMain.handle("veltor:update:version", (event) => {
  assertTrustedSender(event);
  return {
    version: app.getVersion(),
    supported: app.isPackaged && process.platform === "win32" && process.arch === "x64"
  };
});

ipcMain.handle("veltor:update:check", async (event) => {
  assertTrustedSender(event);
  if (!app.isPackaged || process.platform !== "win32" || process.arch !== "x64") {
    return { supported: false, version: app.getVersion() };
  }
  if (updateCheckActive || updateDownloadActive) {
    return { started: false, busy: true };
  }

  updateCheckActive = true;
  try {
    await autoUpdater.checkForUpdates();
    return { started: true };
  } catch (error) {
    updateCheckActive = false;
    const message = String(error?.message || "Update check failed").slice(0, 500);
    sendUpdateEvent({ status: "error", message });
    throw new Error(message);
  }
});

ipcMain.handle("veltor:update:download", async (event) => {
  assertTrustedSender(event);
  if (!app.isPackaged || process.platform !== "win32" || process.arch !== "x64") {
    throw new Error("Automatic updates are supported only in the installed Windows x64 app.");
  }
  if (!updateAvailable) throw new Error("Check for an update before downloading.");
  if (updateDownloadActive || updateDownloaded) return { started: false, busy: true };

  updateDownloadActive = true;
  sendUpdateEvent({ status: "download-starting" });
  try {
    await autoUpdater.downloadUpdate();
    return { started: true };
  } catch (error) {
    updateDownloadActive = false;
    const message = String(error?.message || "Update download failed").slice(0, 500);
    sendUpdateEvent({ status: "error", message });
    throw new Error(message);
  }
});

ipcMain.handle("veltor:update:install", (event) => {
  assertTrustedSender(event);
  if (!updateDownloaded) throw new Error("The update has not finished downloading.");
  sendUpdateEvent({ status: "installing" });
  autoUpdater.quitAndInstall(false, true);
  return { started: true };
});

ipcMain.handle("veltor:memory:get", (event) => {
  assertTrustedSender(event);
  const metrics = app.getAppMetrics();
  const workingSetKB = metrics.reduce((sum, item) => sum + (item.memory?.workingSetSize || 0), 0);
  return {
    processCount: metrics.length,
    workingSetMB: Math.round(workingSetKB / 1024),
    unit: "MB",
    note: "Approximate sum of Veltor process working sets."
  };
});

app.whenReady().then(async () => {
  session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(false);
  });
  session.defaultSession.setPermissionCheckHandler(() => false);
  websiteSession = session.fromPartition("persist:veltor-websites");
  websiteSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(false);
  });
  websiteSession.setPermissionCheckHandler(() => false);
  await loadRuntimeSettings();
  try {
    await applyProxySettings();
  } catch {
    runtimeSettings.proxyEnabled = false;
    runtimeSettings.proxyServer = "";
  }
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  for (const controller of activePageRequests.values()) controller.abort();
  activePageRequests.clear();
  if (process.platform !== "darwin") app.quit();
});
