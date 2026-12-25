/** The inbox of captures, kept by the desktop app. */

export interface Capture {
  id: string;
  kind: "text" | "image";
  createdAt: string;
  text?: string;
  /** Data URL of an image. */
  src?: string;
  name?: string;
}

export interface InboxBridge {
  list: () => Promise<Capture[]>;
  setPlaced: (id: string, placed: boolean) => Promise<void>;
  remove: (id: string) => Promise<void>;
  shortcutRegistered: () => Promise<boolean>;
  /** Off takes away both the shortcut and the inbox; what is in it is kept. */
  enabled: () => Promise<boolean>;
  setEnabled: (enabled: boolean) => Promise<void>;
  onChange: (callback: () => void) => () => void;
}

/** What a capture dragged from the inbox carries. */
export const CAPTURE_TYPE = "application/x-sherlock-capture";
/** Asks the board to put a capture in the middle of the view. */
export const PLACE_EVENT = "board-place-capture";

export function inboxBridge(): InboxBridge | undefined {
  return window.sherlockDesktop?.inbox;
}
