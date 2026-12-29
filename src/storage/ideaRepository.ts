/**
 * IdeaStock - Offline-First Repository (AsyncStorage)
 *
 * ローカル保存（AsyncStorage）を基盤としつつ、すべてのエンティティに
 * `syncStatus` / `version` / `updatedAt` / `deletedAt` を保持することで、
 * 将来的なクラウド同期（Supabase / Firebase / 独自REST API）へ透過的に拡張できる設計。
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
import { Idea, Label, SyncPayload, ThemePreference } from "../types/idea";
import { generateId } from "../utils/idAndDate";
import { INITIAL_IDEAS, INITIAL_LABELS } from "./seedData";

const KEYS = {
  IDEAS: "@ideastock/v1/ideas",
  LABELS: "@ideastock/v1/labels",
  INITIALIZED: "@ideastock/v1/initialized",
  THEME: "@ideastock/v1/theme",
  DEVICE_ID: "@ideastock/v1/device_id",
  AI_MOCK_OVERRIDE: "@ideastock/v1/ai_mock_override",
} as const;

export interface IdeaRepository {
  initialize(): Promise<{ ideas: Idea[]; labels: Label[] }>;
  saveIdeas(ideas: Idea[]): Promise<void>;
  saveLabels(labels: Label[]): Promise<void>;
  getThemePreference(): Promise<ThemePreference>;
  setThemePreference(pref: ThemePreference): Promise<void>;
  getForceMockMode(): Promise<boolean>;
  setForceMockMode(enabled: boolean): Promise<void>;
  buildPendingSyncPayload(ideas: Idea[], labels: Label[]): Promise<SyncPayload>;
}

async function getOrCreateDeviceId(): Promise<string> {
  const existing = await AsyncStorage.getItem(KEYS.DEVICE_ID);
  if (existing) {
    return existing;
  }
  const created = generateId("dev");
  await AsyncStorage.setItem(KEYS.DEVICE_ID, created);
  return created;
}

class AsyncStorageIdeaRepository implements IdeaRepository {
  async initialize(): Promise<{ ideas: Idea[]; labels: Label[] }> {
    const initialized = await AsyncStorage.getItem(KEYS.INITIALIZED);
    if (!initialized) {
      await AsyncStorage.multiSet([
        [KEYS.LABELS, JSON.stringify(INITIAL_LABELS)],
        [KEYS.IDEAS, JSON.stringify(INITIAL_IDEAS)],
        [KEYS.INITIALIZED, "true"],
      ]);
      return { ideas: INITIAL_IDEAS, labels: INITIAL_LABELS };
    }

    const [[, rawIdeas], [, rawLabels]] = await AsyncStorage.multiGet([
      KEYS.IDEAS,
      KEYS.LABELS,
    ]);

    const ideas: Idea[] = rawIdeas ? JSON.parse(rawIdeas) : [];
    const labels: Label[] = rawLabels ? JSON.parse(rawLabels) : [];
    return { ideas, labels };
  }

  async saveIdeas(ideas: Idea[]): Promise<void> {
    await AsyncStorage.setItem(KEYS.IDEAS, JSON.stringify(ideas));
  }

  async saveLabels(labels: Label[]): Promise<void> {
    await AsyncStorage.setItem(KEYS.LABELS, JSON.stringify(labels));
  }

  async getThemePreference(): Promise<ThemePreference> {
    const stored = await AsyncStorage.getItem(KEYS.THEME);
    if (stored === "light" || stored === "dark" || stored === "system") {
      return stored;
    }
    return "system";
  }

  async setThemePreference(pref: ThemePreference): Promise<void> {
    await AsyncStorage.setItem(KEYS.THEME, pref);
  }

  async getForceMockMode(): Promise<boolean> {
    const stored = await AsyncStorage.getItem(KEYS.AI_MOCK_OVERRIDE);
    return stored === "true";
  }

  async setForceMockMode(enabled: boolean): Promise<void> {
    await AsyncStorage.setItem(KEYS.AI_MOCK_OVERRIDE, enabled ? "true" : "false");
  }

  /**
   * 将来的なクラウド同期向けの差分ペイロード生成。
   * syncStatus !== "synced" のローカル変更のみを抽出する。
   */
  async buildPendingSyncPayload(ideas: Idea[], labels: Label[]): Promise<SyncPayload> {
    const deviceId = await getOrCreateDeviceId();
    return {
      deviceId,
      pushedAt: new Date().toISOString(),
      ideas: ideas.filter((item) => item.syncStatus !== "synced"),
      labels: labels.filter((label) => label.syncStatus !== "synced"),
    };
  }
}

export const ideaRepository: IdeaRepository = new AsyncStorageIdeaRepository();
