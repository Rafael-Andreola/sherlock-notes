const { app } = require("electron");

// Often enough for an app left open for days.
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

/**
 * Downloads new versions from the GitHub releases, set in package.json under build.publish.
 * The status is "current", "checking", "downloading" or "ready", and `onChange` gets each new one.
 * A failed check, such as without internet or while the repository is private, is only logged and
 * counts as current. Closing the app also installs a version that is ready.
 */
function createUpdates(onChange) {
  let state = { status: "current", version: null };

  // Run from the source there is nothing to replace.
  if (!app.isPackaged) return { state: () => state, check: () => {}, install: () => {} };

  const { autoUpdater } = require("electron-updater");

  const set = (status, version = null) => {
    // A downloaded version stays ready, whatever a later check says.
    if (state.status === "ready") return;
    state = { status, version };
    onChange(state);
  };

  autoUpdater.on("checking-for-update", () => set("checking"));
  autoUpdater.on("update-available", (info) => set("downloading", info.version));
  autoUpdater.on("update-not-available", () => set("current"));
  autoUpdater.on("update-downloaded", (info) => set("ready", info.version));
  // The updater reports each failure here as well as rejecting the check.
  autoUpdater.on("error", (error) => {
    console.error(`[update] ${error.message}`);
    set("current");
  });

  const check = () => {
    if (state.status !== "current") return;
    autoUpdater.checkForUpdates()
      // Downloading goes on after the check and has its own promise.
      .then((result) => result?.downloadPromise)
      .catch(() => {});
  };
  check();
  setInterval(check, CHECK_INTERVAL_MS).unref?.();

  return {
    state: () => state,
    check,
    /** Closes the app, installs without the installer's questions and opens it again. */
    install: () => {
      if (state.status === "ready") autoUpdater.quitAndInstall(true, true);
    },
  };
}

module.exports = { createUpdates };
