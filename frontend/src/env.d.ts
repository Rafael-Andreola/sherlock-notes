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
    /** Language of the notifications. */
    setLanguage?: (language: string) => Promise<void>;
    /** New versions of the installed app. */
    updates?: import("./services/updates").UpdatesBridge;
  };
}
