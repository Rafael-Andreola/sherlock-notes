const { app, BrowserWindow, Notification, clipboard, globalShortcut, ipcMain, shell } = require("electron");
const { spawn } = require("node:child_process");
const { randomBytes } = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const net = require("node:net");
const path = require("node:path");
const { fileURLToPath } = require("node:url");
const { createInbox } = require("./inbox.cjs");
const { createUpdates } = require("./updates.cjs");

// Backend port used by the Vite proxy in development.
const DEV_BACKEND_PORT = 8000;
// The page keeps preferences such as the theme per address, so the port should not change between runs.
const APP_PORT = 47821;
// Works with the app in the background. Ctrl+Shift+S was avoided: it is "save as" in many programs.
const CAPTURE_SHORTCUT = "CommandOrControl+Alt+S";

// Proves to the backend that a request comes from this app, which allows solo mode without a password.
const desktopToken = randomBytes(32).toString("hex");

let backendProcess;
let mainWindow;
let inbox;
let updates;
let shortcutRegistered = false;
// The page sends these in the chosen language; a capture can only happen after it has loaded.
const notificationTexts = {
  nothing: "Nothing to capture: copy a text or a screenshot and press the shortcut.",
  repeated: "That is already in the inbox.",
  text: "Text in the inbox",
  image: "Image in the inbox.",
  failed: "Could not capture.",
};

function reservePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : null;
      server.close(() => resolve(port));
    });
  });
}

function ensurePortIsFree(port) {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", () => {
      reject(new Error(`A porta ${port} está em uso. Feche o backend iniciado à parte: o app desktop inicia o próprio.`));
    });
    server.listen(port, "127.0.0.1", () => server.close(() => resolve(port)));
  });
}

function waitForUrl(url, timeoutMs = 30_000) {
  const startedAt = Date.now();

  return new Promise((resolve, reject) => {
    const check = () => {
      const request = http.get(url, (response) => {
        if (response.statusCode && response.statusCode < 500) {
          resolve();
          return;
        }
        response.resume();
        schedule();
      });

      request.once("error", schedule);
      request.setTimeout(1000, () => request.destroy());
    };

    const schedule = () => {
      if (Date.now() - startedAt >= timeoutMs) {
        reject(new Error(`Servidor não ficou disponível: ${url}`));
        return;
      }
      setTimeout(check, 250);
    };

    check();
  });
}

function waitForBackend(port, timeoutMs = 30_000) {
  const startedAt = Date.now();

  return new Promise((resolve, reject) => {
    const check = () => {
      const request = http.get(`http://127.0.0.1:${port}/api/health`, (response) => {
        if (response.statusCode === 200) {
          resolve();
          return;
        }
        response.resume();
        schedule();
      });

      request.once("error", schedule);
      request.setTimeout(1000, () => request.destroy());
    };

    const schedule = () => {
      if (Date.now() - startedAt >= timeoutMs) {
        reject(new Error("O backend não iniciou dentro do prazo."));
        return;
      }
      setTimeout(check, 250);
    };

    check();
  });
}

function resolvePaths() {
  if (app.isPackaged) {
    return {
      backendDir: path.join(process.resourcesPath, "backend"),
      frontendDir: path.join(process.resourcesPath, "frontend", "dist"),
      dataDir: path.join(app.getPath("userData"), "data"),
      pythonExe: path.join(process.resourcesPath, "python", process.platform === "win32" ? "python.exe" : "bin/python3"),
    };
  }

  const projectDir = app.getAppPath();
  return {
    backendDir: path.join(projectDir, "backend"),
    frontendDir: path.join(projectDir, "frontend", "dist"),
    dataDir: path.join(projectDir, "data"),
    pythonExe: path.join(projectDir, ".venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python"),
  };
}

/** The usual port, or any free one when another program has it. */
async function appPort() {
  try {
    return await ensurePortIsFree(APP_PORT);
  } catch {
    return reservePort();
  }
}

async function startBackend(isDevelopment) {
  const port = isDevelopment ? await ensurePortIsFree(DEV_BACKEND_PORT) : await appPort();
  const locations = resolvePaths();
  const databaseDir = path.join(locations.dataDir, "database");
  const uploadsDir = path.join(locations.dataDir, "uploads");

  backendProcess = spawn(
    locations.pythonExe,
    [
      "-m",
      "uvicorn",
      "app.main:app",
      "--app-dir",
      locations.backendDir,
      "--host",
      "127.0.0.1",
      "--port",
      String(port),
    ],
    {
      cwd: locations.backendDir,
      env: {
        ...process.env,
        DATABASE_PATH: path.join(databaseDir, "investigation.db"),
        UPLOADS_PATH: uploadsDir,
        FRONTEND_DIST_PATH: locations.frontendDir,
        DESKTOP_TOKEN: desktopToken,
        CORS_ORIGINS: '["http://127.0.0.1:' + port + '"]',
      },
      windowsHide: true,
    },
  );

  backendProcess.stdout?.on("data", (chunk) => console.log(`[backend] ${chunk}`));
  backendProcess.stderr?.on("data", (chunk) => console.error(`[backend] ${chunk}`));

  await waitForBackend(port);
  return port;
}

async function createWindow() {
  const isDevelopment = process.env.ELECTRON_DEV === "1";
  const port = await startBackend(isDevelopment);
  const appOrigin = isDevelopment ? "http://127.0.0.1:5173" : `http://127.0.0.1:${port}`;

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 390,
    minHeight: 600,
    title: "sherlock-notes",
    // Electron's default menu is hidden rather than removed, so its shortcuts, such as zoom, keep working.
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, "preload.cjs"),
    },
  });

  // The page never sees the token: it is added only to requests to the app's own API.
  mainWindow.webContents.session.webRequest.onBeforeSendHeaders((details, callback) => {
    const requestHeaders = { ...details.requestHeaders };
    if (details.url.startsWith(`${appOrigin}/api/`)) {
      requestHeaders["X-Desktop-Token"] = desktopToken;
    }
    callback({ requestHeaders });
  });

  // Copying an element's id is the only permission the page needs.
  const isAllowed = (permission) => permission === "clipboard-sanitized-write";
  mainWindow.webContents.session.setPermissionRequestHandler((_contents, permission, callback) => {
    callback(isAllowed(permission));
  });
  mainWindow.webContents.session.setPermissionCheckHandler((_contents, permission) => isAllowed(permission));

  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (new URL(url).origin !== appOrigin) event.preventDefault();
  });

  if (isDevelopment) {
    await waitForUrl(`${appOrigin}/`);
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    // Other schemes, such as file: or a program's own, could start something on the computer.
    if (new URL(url).protocol === "https:") shell.openExternal(url);
    return { action: "deny" };
  });

  // Versions up to 1.2.0 let the page be cached, which would show the previous screens after an update.
  await mainWindow.webContents.session.clearCache();
  await mainWindow.loadURL(`${appOrigin}/`);
}

const IMAGE_MIME_BY_EXT = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".bmp": "image/bmp",
};

async function clipboardBytes(items, type) {
  const item = items.find((candidate) => candidate.types.includes(type));
  return item ? Buffer.from(await (await item.getType(type)).arrayBuffer()) : null;
}

/** The image on the clipboard, or the image file copied in the file manager. */
async function readClipboardImage() {
  const items = await clipboard.read();
  const picture = await clipboardBytes(items, "image/png");
  if (picture?.length) {
    return { data: picture, extension: "png", mime: "image/png", name: "clipboard.png" };
  }

  if (process.platform === "win32") {
    const list = (await clipboardBytes(items, "text/uri-list"))?.toString("utf8") ?? "";
    const uri = list.split(/\r?\n/).find((line) => line.startsWith("file:"));
    const filePath = uri && fileURLToPath(uri.trim());
    if (filePath && fs.existsSync(filePath)) {
      const ext = path.extname(filePath).toLowerCase();
      const mime = IMAGE_MIME_BY_EXT[ext];
      if (mime) {
        const content = fs.readFileSync(filePath);
        if (content.length > 0 && content.length <= 15 * 1024 * 1024) {
          return { data: content, extension: ext.slice(1), mime, name: path.basename(filePath) };
        }
      }
    }
  }

  return null;
}

ipcMain.handle("read-clipboard-image", async () => {
  const image = await readClipboardImage();
  return image && { src: `data:${image.mime};base64,${image.data.toString("base64")}`, name: image.name };
});

function notify(body) {
  if (!Notification.isSupported()) return;
  const notification = new Notification({ title: "Sherlock Notes", body, silent: true });
  notification.on("click", showMainWindow);
  notification.show();
}

function inboxChanged() {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("inbox:changed");
}

/** Takes what was copied to the inbox. Text goes first: programs such as Word also put a picture of it. */
async function capture() {
  try {
    const text = (await clipboard.readText()).trim();
    const image = text ? null : await readClipboardImage();
    if (!text && !image) {
      notify(notificationTexts.nothing);
      return;
    }
    const added = inbox.add(text ? { text } : { ...image, image: image.data });
    if (!added) {
      notify(notificationTexts.repeated);
      return;
    }
    inboxChanged();
    notify(added.kind === "text"
      ? `${notificationTexts.text}: ${added.text.slice(0, 80)}`
      : notificationTexts.image);
  } catch (error) {
    console.error(error);
    notify(notificationTexts.failed);
  }
}

ipcMain.handle("inbox:list", () => inbox.list());
ipcMain.handle("inbox:set-placed", (_event, id, placed) => {
  inbox.setPlaced(String(id), Boolean(placed));
  inboxChanged();
});
ipcMain.handle("inbox:remove", (_event, id) => {
  inbox.remove(String(id));
  inboxChanged();
});
ipcMain.handle("inbox:shortcut-registered", () => shortcutRegistered);
ipcMain.handle("inbox:enabled", () => inbox.isEnabled());
ipcMain.handle("inbox:set-enabled", (_event, enabled) => {
  inbox.setEnabled(Boolean(enabled));
  applyShortcut();
});

/** Takes the shortcut, or gives it back to the other programs when capture is off. */
function applyShortcut() {
  globalShortcut.unregister(CAPTURE_SHORTCUT);
  shortcutRegistered = inbox.isEnabled() && globalShortcut.register(CAPTURE_SHORTCUT, capture);
}

function setUpCapture() {
  // Windows shows notifications only for an app with a known identity.
  app.setAppUserModelId(app.isPackaged ? "br.rpg.sherlocknotes" : process.execPath);
  inbox = createInbox(path.join(resolvePaths().dataDir, "inbox"));
  try {
    inbox.purge();
  } catch (error) {
    console.error(error);
  }
  applyShortcut();
}

ipcMain.handle("app:version", () => app.getVersion());
ipcMain.handle("app:set-notification-texts", (_event, texts) => {
  for (const key of Object.keys(notificationTexts)) {
    if (typeof texts?.[key] === "string") notificationTexts[key] = texts[key].slice(0, 200);
  }
});
ipcMain.handle("updates:state", () => updates?.state() ?? { status: "current", version: null });
ipcMain.handle("updates:check", () => updates?.check());
ipcMain.handle("updates:install", () => {
  // The installer replaces the bundled Python, which must not be running.
  backendProcess?.kill();
  updates?.install();
});

function setUpUpdates() {
  updates = createUpdates((state) => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("updates:changed", state);
  });
}

function showMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

// Only one app at a time: a second one would take another port, losing the theme and language,
// and would write to the same data. Opening it again brings up the window already there.
if (app.requestSingleInstanceLock()) {
  app.on("second-instance", showMainWindow);
  app.whenReady().then(async () => {
    setUpCapture();
    await createWindow();
    setUpUpdates();
  }).catch((error) => {
    console.error(error);
    app.quit();
  });
} else {
  app.quit();
}

app.on("window-all-closed", () => app.quit());
app.on("will-quit", () => globalShortcut.unregisterAll());
app.on("before-quit", () => {
  if (backendProcess && !backendProcess.killed) {
    backendProcess.kill();
  }
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow().catch(console.error);
  }
});
