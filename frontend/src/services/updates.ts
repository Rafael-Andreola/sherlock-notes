import { ref } from "vue";

export interface UpdateState {
  /** A check that fails counts as current. */
  status: "current" | "checking" | "downloading" | "ready";
  /** The new version, while downloading or ready. */
  version: string | null;
}

export interface UpdatesBridge {
  state: () => Promise<UpdateState>;
  check: () => Promise<void>;
  install: () => Promise<void>;
  /** Returns a function that stops listening. */
  onChange: (callback: (state: UpdateState) => void) => () => void;
}

const bridge = window.sherlockDesktop?.updates;

/** Null in a browser, where there is nothing to update. */
export const updateState = ref<UpdateState | null>(null);
export const installing = ref(false);

bridge?.onChange((state) => (updateState.value = state));
// A change may have happened before the page was listening.
void bridge?.state().then((state) => (updateState.value ??= state));

export function checkForUpdates(): void {
  void bridge?.check();
}

export function installUpdate(): void {
  installing.value = true;
  void bridge?.install();
}
