export interface Session {
  id: string;
  name: string;
  status: string;
  access_code?: string;
  icon?: string | null;
}

export interface Player {
  id: string;
  display_name: string;
  role: "master" | "player";
  last_seen_at: string | null;
}

export interface AuthData {
  token: string;
  expires_at: string;
  session: Session;
  player: Player;
}

export interface CaseSummary {
  id: string;
  name: string;
  status: string;
  icon: string | null;
  clue_count: number;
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
  evidence_id: string | null;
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

export type ObjectAction = "edit-text" | "edit-caption" | "edit-title" | "copy-id" | "duplicate" | "delete";

export interface EvidenceElement {
  id: string;
  evidence_id: string;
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

export interface Evidence {
  id: string;
  session_id: string;
  title: string;
  description: string;
  media_file_id: string | null;
  visibility_status: "hidden" | "revealed";
  board_x: number;
  board_y: number;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface Board {
  id: string;
  session_id: string;
  name: string;
  elements: BoardElement[];
}
