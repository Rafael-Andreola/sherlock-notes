const { app, BrowserWindow, clipboard, ipcMain, shell } = require("electron");
const { spawn } = require("node:child_process");
const { randomBytes } = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const net = require("node:net");
const path = require("node:path");

// Backend port used by the Vite proxy in development.
const DEV_BACKEND_PORT = 8000;
// The page keeps preferences such as the theme per address, so the port should not change between runs.
const APP_PORT = 47821;

// Proves to the backend that a request comes from this app, which allows solo mode without a password.
const desktopToken = randomBytes(32).toString("hex");

let backendProcess;
let mainWindow;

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
      pythonExe: path.join(process.resourcesPath, "python", "python.exe"),
    };
  }

  const projectDir = app.getAppPath();
  return {
    backendDir: path.join(projectDir, "backend"),
    frontendDir: path.join(projectDir, "frontend", "dist"),
    dataDir: path.join(projectDir, "data"),
    pythonExe: path.join(projectDir, ".venv", "Scripts", "python.exe"),
  };
}

/** The usual port, or any free one when it is taken, such as by a second window of the app. */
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

  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (new URL(url).origin !== appOrigin) event.preventDefault();
  });

  if (isDevelopment) {
    await waitForUrl(`${appOrigin}/`);
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });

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

ipcMain.handle("read-clipboard-image", () => {
  const image = clipboard.readImage();
  if (!image.isEmpty()) {
    return { src: image.toDataURL(), name: "clipboard.png" };
  }

  if (process.platform === "win32" && clipboard.has("FileNameW")) {
    const rawPath = clipboard.readBuffer("FileNameW").toString("utf16le");
    const filePath = rawPath.split("\0")[0]?.trim();
    if (filePath && fs.existsSync(filePath)) {
      const ext = path.extname(filePath).toLowerCase();
      const mime = IMAGE_MIME_BY_EXT[ext];
      if (mime) {
        const content = fs.readFileSync(filePath);
        if (content.length > 0 && content.length <= 15 * 1024 * 1024) {
          return { src: `data:${mime};base64,${content.toString("base64")}`, name: path.basename(filePath) };
        }
      }
    }
  }

  return null;
});

app.whenReady().then(createWindow).catch((error) => {
  console.error(error);
  app.quit();
});

app.on("window-all-closed", () => app.quit());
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
