const { app } = require("electron");

// Often enough for an app left open for days.
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

/**
 * Downloads new versions from the GitHub releases, set in package.json under build.publish.
 * A failed check, such as without internet or while the repository is private, is only logged.
 * `onReady` gets the version once it can be installed; closing the app also installs it.
 */
function createUpdates(onReady) {
  // Run from the source there is nothing to replace.
  if (!app.isPackaged) return { readyVersion: () => null, install: () => {} };

  const { autoUpdater } = require("electron-updater");
  let readyVersion = null;

  // The updater reports each failure here as well as rejecting the check.
  autoUpdater.on("error", (error) => console.error(`[update] ${error.message}`));
  autoUpdater.on("update-downloaded", (info) => {
    readyVersion = info.version;
    onReady(info.version);
  });

  const check = () => {
    autoUpdater.checkForUpdates()
      // Downloading goes on after the check and has its own promise.
      .then((result) => result?.downloadPromise)
      .catch(() => {});
  };
  check();
  setInterval(check, CHECK_INTERVAL_MS).unref?.();

  return {
    readyVersion: () => readyVersion,
    /** Closes the app, installs without the installer's questions and opens it again. */
    install: () => {
      if (readyVersion) autoUpdater.quitAndInstall(true, true);
    },
  };
}

module.exports = { createUpdates };
