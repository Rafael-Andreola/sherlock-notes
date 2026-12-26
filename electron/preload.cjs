const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("sherlockDesktop", {
  isElectron: true,
  readClipboardImage: () => ipcRenderer.invoke("read-clipboard-image"),
  version: () => ipcRenderer.invoke("app:version"),
  updates: {
    readyVersion: () => ipcRenderer.invoke("updates:ready-version"),
    install: () => ipcRenderer.invoke("updates:install"),
    /** Returns a function that stops listening. */
    onReady: (callback) => {
      const listener = (_event, version) => callback(version);
      ipcRenderer.on("updates:ready", listener);
      return () => ipcRenderer.removeListener("updates:ready", listener);
    },
  },
  inbox: {
    list: () => ipcRenderer.invoke("inbox:list"),
    setPlaced: (id, placed) => ipcRenderer.invoke("inbox:set-placed", id, placed),
    remove: (id) => ipcRenderer.invoke("inbox:remove", id),
    shortcutRegistered: () => ipcRenderer.invoke("inbox:shortcut-registered"),
    enabled: () => ipcRenderer.invoke("inbox:enabled"),
    setEnabled: (enabled) => ipcRenderer.invoke("inbox:set-enabled", enabled),
    /** Returns a function that stops listening. */
    onChange: (callback) => {
      const listener = () => callback();
      ipcRenderer.on("inbox:changed", listener);
      return () => ipcRenderer.removeListener("inbox:changed", listener);
    },
  },
});
