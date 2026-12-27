export interface Session {
  id: string;
  name: string;
  status: string;
  icon?: string | null;
}

export interface AuthData {
  token: string;
  expires_at: string;
  session: Session;
}

export interface CaseSummary {
  id: string;
  name: string;
  status: string;
  icon: string | null;
  last_activity_at: string;
}

export interface CaseImage {
  src: string;
  name: string;
  /** What mentions of the image are read as; empty falls back to the caption. */
  label: string;
  /** Group in the images tab; empty when it is in none. */
  folder: string;
  places: string[];
  /** An element on the board that shows the image; null when only clues do. */
  element_id: string | null;
}

export interface BoardElement {
  id: string;
  board_id: string;
  type: "text" | "image" | "document" | "arrow" | "shape" | "drawing";
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  z_index: number;
  content: Record<string, unknown>;
  version: number;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export type ObjectAction = "edit-text" | "edit-caption" | "edit-label" | "edit-title" | "edit-string-text" | "copy-id" | "duplicate" | "to-front" | "to-back" | "delete";

export interface Board {
  id: string;
  session_id: string;
  name: string;
  elements: BoardElement[];
}
