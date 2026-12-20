const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("sherlockDesktop", {
  isElectron: true,
});
