const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("sherlockDesktop", {
  isElectron: true,
  readClipboardImage: () => ipcRenderer.invoke("read-clipboard-image"),
});
