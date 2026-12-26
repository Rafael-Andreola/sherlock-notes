import { ref } from "vue";

/** The version of the desktop app; stays empty in a browser. */
export const appVersion = ref("");

void window.sherlockDesktop?.version?.().then((version) => (appVersion.value = version));
