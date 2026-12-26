/// <reference types="vite/client" />

declare module "*.vue" {
  import type { DefineComponent } from "vue";
  const component: DefineComponent;
  export default component;
}

interface Window {
  sherlockDesktop?: {
    isElectron: boolean;
    readClipboardImage?: () => Promise<{ src: string; name: string } | null>;
    inbox?: import("./services/inbox").InboxBridge;
    version?: () => Promise<string>;
    /** New versions of the installed app. */
    updates?: {
      readyVersion: () => Promise<string | null>;
      install: () => Promise<void>;
      onReady: (callback: (version: string) => void) => () => void;
    };
  };
}
