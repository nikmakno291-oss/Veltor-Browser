"use strict";

const { app, BrowserWindow, shell, ipcMain, session, dialog, net } = require("electron");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const fs = require("node:fs/promises");
const { execFile } = require("node:child_process");
const { normalizeProxyServer } = require("./proxy-config.cjs");
const { interpretDefenderExitCode } = require("./defender-result.cjs");
const { fetchPage } = require("./page-fetch.cjs");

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
  if (runtimeSettings.proxyEnabled && runtimeSettings.proxyServer) {
    await session.defaultSession.setProxy({
      mode: "fixed_servers",
      proxyRules: runtimeSettings.proxyServer,
      proxyBypassRules: "localhost;127.0.0.1;[::1]"
    });
  } else {
    await session.defaultSession.setProxy({ mode: "system" });
  }
  await session.defaultSession.closeAllConnections();
}

function applyWebRTCProtection(enabled) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.setWebRTCIPHandlingPolicy(
      enabled ? "disable_non_proxied_udp" : "default"
    );
  }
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
    mainWindow = null;
  });
  mainWindow.loadFile(path.join(__dirname, "..", "index.html"));
}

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
  return { mode: safeMode };
});

ipcMain.handle("veltor:cache:clear", async (event) => {
  assertTrustedSender(event);
  await session.defaultSession.clearCache();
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
