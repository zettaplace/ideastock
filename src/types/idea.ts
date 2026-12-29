/**
 * IdeaStock - Core Domain Types
 * オフラインファースト永続化と将来的なクラウド同期（SyncMetadata）を見据えた型定義。
 */

export type SyncStatus = "local" | "pending" | "synced";

export type InputSource = "voice" | "text";

export type ThemePreference = "system" | "light" | "dark";

export type LabelColorKey =
  | "sky"
  | "teal"
  | "indigo"
  | "mint"
  | "amber"
  | "rose"
  | "violet"
  | "coral"
  | "sage"
  | "slate";

export interface SyncMetadata {
  syncStatus: SyncStatus;
  version: number;
  lastSyncedAt?: string | null;
  deletedAt?: string | null;
}

export interface Label extends SyncMetadata {
  id: string;
  name: string;
  colorKey: LabelColorKey;
  createdAt: string;
  updatedAt: string;
}

export interface Idea extends SyncMetadata {
  id: string;
  title: string;
  body: string;
  rawTranscript?: string;
  labelIds: string[];
  source: InputSource;
  isArchived: boolean;
  isPinned?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SuggestedLabel {
  name: string;
  isExisting: boolean;
  matchedLabelId?: string;
  suggestedColorKey: LabelColorKey;
  reason?: string;
}

export interface ParsedIdeaCandidate {
  title: string;
  body: string;
  suggestedLabels: SuggestedLabel[];
  removedFillers: string[];
  rawInput: string;
  parserMode: "gemini" | "proxy" | "mock";
  modelName?: string;
}

export interface SyncPayload {
  deviceId: string;
  pushedAt: string;
  ideas: Idea[];
  labels: Label[];
}
