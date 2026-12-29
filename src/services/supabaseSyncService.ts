/**
 * IdeaStock - Supabase Cloud Sync & Auth Service (Zero-Dependency REST/GoTrue Client)
 *
 * 外部SDKへの依存なしに標準 fetch のみで Supabase Auth + PostgREST + RLS と連携。
 * Web（GitHub Pages / Vercel）と Android（Expo）の両方で同じコードが動作します。
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
import { Idea, InputSource, Label, LabelColorKey } from "../types/idea";

const STORAGE_KEYS = {
  CONFIG: "@ideastock/v1/supabase_config",
  SESSION: "@ideastock/v1/supabase_session",
  LAST_SYNCED: "@ideastock/v1/supabase_last_synced",
} as const;

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  fromEnv?: boolean;
}

export interface SupabaseSession {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // Unix seconds
  user: {
    id: string;
    email: string;
  };
}

export interface SyncResult {
  ideas: Idea[];
  labels: Label[];
  pushedCount: number;
  pulledCount: number;
  syncedAt: string;
}

interface RemoteLabelRow {
  id: string;
  user_id: string;
  name: string;
  color_key: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  version: number;
}

interface RemoteIdeaRow {
  id: string;
  user_id: string;
  title: string;
  body: string;
  raw_transcript: string | null;
  label_ids: string[] | null;
  source: string;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  version: number;
}

function normalizeUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, "");
}

function getEnvConfig(): SupabaseConfig | null {
  const url = normalizeUrl(process.env.EXPO_PUBLIC_SUPABASE_URL || "");
  const anonKey = (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || "").trim();
  if (url && anonKey) {
    return { url, anonKey, fromEnv: true };
  }
  return null;
}

export async function loadSupabaseConfig(): Promise<SupabaseConfig | null> {
  const raw = await AsyncStorage.getItem(STORAGE_KEYS.CONFIG);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as SupabaseConfig;
      if (parsed.url && parsed.anonKey) {
        return {
          url: normalizeUrl(parsed.url),
          anonKey: parsed.anonKey.trim(),
          fromEnv: false,
        };
      }
    } catch {
      // ignore corrupted config
    }
  }
  return getEnvConfig();
}

export async function saveSupabaseConfig(
  url: string,
  anonKey: string
): Promise<SupabaseConfig> {
  const cleaned: SupabaseConfig = {
    url: normalizeUrl(url),
    anonKey: anonKey.trim(),
    fromEnv: false,
  };
  if (!cleaned.url.startsWith("https://")) {
    throw new Error("Supabase URL は https:// から始まるURLを入力してください。");
  }
  if (!cleaned.anonKey) {
    throw new Error("Supabase Anon Key（Publishable Key）を入力してください。");
  }
  await AsyncStorage.setItem(STORAGE_KEYS.CONFIG, JSON.stringify(cleaned));
  return cleaned;
}

export async function clearSupabaseConfig(): Promise<void> {
  await AsyncStorage.multiRemove([
    STORAGE_KEYS.CONFIG,
    STORAGE_KEYS.SESSION,
    STORAGE_KEYS.LAST_SYNCED,
  ]);
}

export async function loadSupabaseSession(): Promise<SupabaseSession | null> {
  const raw = await AsyncStorage.getItem(STORAGE_KEYS.SESSION);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as SupabaseSession;
    if (parsed.accessToken && parsed.user?.id) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export async function loadLastSyncedAt(): Promise<string | null> {
  return AsyncStorage.getItem(STORAGE_KEYS.LAST_SYNCED);
}

async function persistSession(session: SupabaseSession | null): Promise<void> {
  if (!session) {
    await AsyncStorage.removeItem(STORAGE_KEYS.SESSION);
    return;
  }
  await AsyncStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(session));
}

function parseErrorMessage(body: unknown, fallback: string): string {
  if (body && typeof body === "object") {
    const rec = body as Record<string, unknown>;
    const raw =
      (typeof rec.msg === "string" && rec.msg) ||
      (typeof rec.error_description === "string" && rec.error_description) ||
      (typeof rec.message === "string" && rec.message) ||
      (typeof rec.error === "string" && rec.error);
    if (raw) {
      if (raw.includes("Invalid login credentials")) {
        return "メールアドレスまたはパスワードが正しくありません。";
      }
      if (raw.includes("Email not confirmed")) {
        return "確認メールのリンクをクリックしてからログインしてください。";
      }
      if (raw.includes("User already registered")) {
        return "このメールアドレスはすでに登録されています。ログインに切り替えてください。";
      }
      if (raw.includes("Could not find the table") || raw.includes("relation") || raw.includes("42P01")) {
        return "Supabase 側にテーブルが未作成です。supabase/schema.sql を SQL Editor で実行してください。";
      }
      return raw;
    }
  }
  return fallback;
}

function extractSessionFromAuthResponse(
  data: Record<string, unknown>
): SupabaseSession | null {
  const accessToken = typeof data.access_token === "string" ? data.access_token : "";
  const refreshToken = typeof data.refresh_token === "string" ? data.refresh_token : "";
  const expiresIn = typeof data.expires_in === "number" ? data.expires_in : 3600;
  const userObj = data.user as { id?: string; email?: string } | undefined;

  if (!accessToken || !userObj?.id) {
    return null;
  }
  return {
    accessToken,
    refreshToken,
    expiresAt: Math.floor(Date.now() / 1000) + expiresIn,
    user: {
      id: userObj.id,
      email: userObj.email || "",
    },
  };
}

export async function signInWithSupabase(
  config: SupabaseConfig,
  email: string,
  password: string
): Promise<SupabaseSession> {
  const resp = await fetch(`${config.url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: {
      apikey: config.anonKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email: email.trim(), password }),
  });

  const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
  if (!resp.ok) {
    throw new Error(parseErrorMessage(data, `ログインに失敗しました (HTTP ${resp.status})`));
  }

  const session = extractSessionFromAuthResponse(data);
  if (!session) {
    throw new Error("認証トークンの取得に失敗しました。");
  }
  await persistSession(session);
  return session;
}

export async function signUpWithSupabase(
  config: SupabaseConfig,
  email: string,
  password: string
): Promise<{ session: SupabaseSession | null; needsEmailConfirmation: boolean }> {
  const resp = await fetch(`${config.url}/auth/v1/signup`, {
    method: "POST",
    headers: {
      apikey: config.anonKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email: email.trim(), password }),
  });

  const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
  if (!resp.ok) {
    throw new Error(parseErrorMessage(data, `アカウント作成に失敗しました (HTTP ${resp.status})`));
  }

  const session = extractSessionFromAuthResponse(data);
  if (session) {
    await persistSession(session);
    return { session, needsEmailConfirmation: false };
  }
  return { session: null, needsEmailConfirmation: true };
}

export async function signOutFromSupabase(
  config: SupabaseConfig | null,
  session: SupabaseSession | null
): Promise<void> {
  if (config && session?.accessToken) {
    try {
      await fetch(`${config.url}/auth/v1/logout`, {
        method: "POST",
        headers: {
          apikey: config.anonKey,
          Authorization: `Bearer ${session.accessToken}`,
        },
      });
    } catch {
      // オフラインでもローカルログアウトを優先
    }
  }
  await persistSession(null);
}

async function ensureFreshSession(
  config: SupabaseConfig,
  session: SupabaseSession
): Promise<SupabaseSession> {
  const nowSec = Math.floor(Date.now() / 1000);
  if (session.expiresAt - nowSec > 60) {
    return session;
  }
  if (!session.refreshToken) {
    throw new Error("セッションの有効期限が切れました。再度ログインしてください。");
  }

  const resp = await fetch(`${config.url}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: {
      apikey: config.anonKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ refresh_token: session.refreshToken }),
  });

  const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
  if (!resp.ok) {
    await persistSession(null);
    throw new Error("セッションの有効期限が切れました。再度ログインしてください。");
  }

  const refreshed = extractSessionFromAuthResponse(data);
  if (!refreshed) {
    await persistSession(null);
    throw new Error("セッションの更新に失敗しました。再度ログインしてください。");
  }
  await persistSession(refreshed);
  return refreshed;
}

function remoteRowToLabel(row: RemoteLabelRow, syncedAt: string): Label {
  return {
    id: row.id,
    name: row.name,
    colorKey: (row.color_key || "sky") as LabelColorKey,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
    version: row.version || 1,
    syncStatus: "synced",
    lastSyncedAt: syncedAt,
  };
}

function labelToRemoteRow(label: Label, userId: string): RemoteLabelRow {
  return {
    id: label.id,
    user_id: userId,
    name: label.name,
    color_key: label.colorKey,
    created_at: label.createdAt,
    updated_at: label.updatedAt,
    deleted_at: label.deletedAt ?? null,
    version: label.version || 1,
  };
}

function remoteRowToIdea(row: RemoteIdeaRow, syncedAt: string): Idea {
  return {
    id: row.id,
    title: row.title,
    body: row.body || "",
    rawTranscript: row.raw_transcript || undefined,
    labelIds: Array.isArray(row.label_ids) ? row.label_ids : [],
    source: (row.source === "voice" ? "voice" : "text") as InputSource,
    isArchived: Boolean(row.is_archived),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
    version: row.version || 1,
    syncStatus: "synced",
    lastSyncedAt: syncedAt,
  };
}

function ideaToRemoteRow(idea: Idea, userId: string): RemoteIdeaRow {
  return {
    id: idea.id,
    user_id: userId,
    title: idea.title,
    body: idea.body,
    raw_transcript: idea.rawTranscript ?? null,
    label_ids: idea.labelIds,
    source: idea.source,
    is_archived: idea.isArchived,
    created_at: idea.createdAt,
    updated_at: idea.updatedAt,
    deleted_at: idea.deletedAt ?? null,
    version: idea.version || 1,
  };
}

function compareRecency(aUpdated: string, aVer: number, bUpdated: string, bVer: number): number {
  const tA = new Date(aUpdated).getTime() || 0;
  const tB = new Date(bUpdated).getTime() || 0;
  if (tA !== tB) return tA - tB;
  return (aVer || 0) - (bVer || 0);
}

/**
 * ローカルデータと Supabase クラウドDBを双方向マージ同期する（Last-Write-Wins + 削除トゥームストーン対応）。
 */
export async function syncWithSupabase(
  config: SupabaseConfig,
  session: SupabaseSession,
  localIdeas: Idea[],
  localLabels: Label[]
): Promise<{ result: SyncResult; session: SupabaseSession }> {
  const activeSession = await ensureFreshSession(config, session);
  const headers = {
    apikey: config.anonKey,
    Authorization: `Bearer ${activeSession.accessToken}`,
    "Content-Type": "application/json",
  };

  // 1. クラウド側の全ラベル＆アイデアを取得（RLSで本人のみ返却）
  const [labelsResp, ideasResp] = await Promise.all([
    fetch(`${config.url}/rest/v1/labels?select=*&order=created_at.asc`, { headers }),
    fetch(`${config.url}/rest/v1/ideas?select=*&order=created_at.desc`, { headers }),
  ]);

  if (!labelsResp.ok) {
    const errBody = await labelsResp.json().catch(() => ({}));
    throw new Error(parseErrorMessage(errBody, `ラベル取得エラー (HTTP ${labelsResp.status})`));
  }
  if (!ideasResp.ok) {
    const errBody = await ideasResp.json().catch(() => ({}));
    throw new Error(parseErrorMessage(errBody, `アイデア取得エラー (HTTP ${ideasResp.status})`));
  }

  const remoteLabelRows = (await labelsResp.json()) as RemoteLabelRow[];
  const remoteIdeaRows = (await ideasResp.json()) as RemoteIdeaRow[];
  const syncedAt = new Date().toISOString();

  const remoteHasData = remoteLabelRows.length > 0 || remoteIdeaRows.length > 0;

  // 2. ラベルのマージ
  const remoteLabelMap = new Map<string, Label>();
  remoteLabelRows.forEach((row) => {
    remoteLabelMap.set(row.id, remoteRowToLabel(row, syncedAt));
  });

  const mergedLabelsMap = new Map<string, Label>(remoteLabelMap);
  const labelsToPush: Label[] = [];
  let pulledCount = 0;

  for (const local of localLabels) {
    // すでにクラウドにデータがある別端末でログインした際、未編集の初期シードラベルはクラウド側を優先
    if (remoteHasData && local.syncStatus === "local" && !remoteLabelMap.has(local.id)) {
      continue;
    }

    const remote = remoteLabelMap.get(local.id);
    if (!remote) {
      const next: Label = { ...local, syncStatus: "synced", lastSyncedAt: syncedAt };
      mergedLabelsMap.set(local.id, next);
      labelsToPush.push(next);
    } else if (
      local.syncStatus === "pending" &&
      compareRecency(local.updatedAt, local.version, remote.updatedAt, remote.version) >= 0
    ) {
      const next: Label = { ...local, syncStatus: "synced", lastSyncedAt: syncedAt };
      mergedLabelsMap.set(local.id, next);
      labelsToPush.push(next);
    }
  }

  for (const remoteId of remoteLabelMap.keys()) {
    if (!localLabels.some((l) => l.id === remoteId)) {
      pulledCount += 1;
    }
  }

  // 3. アイデアのマージ
  const remoteIdeaMap = new Map<string, Idea>();
  remoteIdeaRows.forEach((row) => {
    remoteIdeaMap.set(row.id, remoteRowToIdea(row, syncedAt));
  });

  const mergedIdeasMap = new Map<string, Idea>(remoteIdeaMap);
  const ideasToPush: Idea[] = [];

  for (const local of localIdeas) {
    // 未編集の初期シードアイデアは、すでにクラウドにデータがある場合スキップ
    if (remoteHasData && local.syncStatus === "local" && !remoteIdeaMap.has(local.id)) {
      continue;
    }

    const remote = remoteIdeaMap.get(local.id);
    if (!remote) {
      const next: Idea = { ...local, syncStatus: "synced", lastSyncedAt: syncedAt };
      mergedIdeasMap.set(local.id, next);
      ideasToPush.push(next);
    } else if (
      local.syncStatus === "pending" &&
      compareRecency(local.updatedAt, local.version, remote.updatedAt, remote.version) >= 0
    ) {
      const next: Idea = { ...local, syncStatus: "synced", lastSyncedAt: syncedAt };
      mergedIdeasMap.set(local.id, next);
      ideasToPush.push(next);
    }
  }

  for (const remoteId of remoteIdeaMap.keys()) {
    if (!localIdeas.some((i) => i.id === remoteId)) {
      pulledCount += 1;
    }
  }

  // 4. ローカル変更を Supabase へ Upsert
  if (labelsToPush.length > 0) {
    const pushLabelsResp = await fetch(`${config.url}/rest/v1/labels?on_conflict=id`, {
      method: "POST",
      headers: {
        ...headers,
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify(
        labelsToPush.map((l) => labelToRemoteRow(l, activeSession.user.id))
      ),
    });
    if (!pushLabelsResp.ok) {
      const errBody = await pushLabelsResp.json().catch(() => ({}));
      throw new Error(parseErrorMessage(errBody, `ラベル保存エラー (HTTP ${pushLabelsResp.status})`));
    }
  }

  if (ideasToPush.length > 0) {
    const pushIdeasResp = await fetch(`${config.url}/rest/v1/ideas?on_conflict=id`, {
      method: "POST",
      headers: {
        ...headers,
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify(
        ideasToPush.map((i) => ideaToRemoteRow(i, activeSession.user.id))
      ),
    });
    if (!pushIdeasResp.ok) {
      const errBody = await pushIdeasResp.json().catch(() => ({}));
      throw new Error(parseErrorMessage(errBody, `アイデア保存エラー (HTTP ${pushIdeasResp.status})`));
    }
  }

  await AsyncStorage.setItem(STORAGE_KEYS.LAST_SYNCED, syncedAt);

  const mergedLabels = Array.from(mergedLabelsMap.values()).sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );
  const mergedIdeas = Array.from(mergedIdeasMap.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  return {
    session: activeSession,
    result: {
      ideas: mergedIdeas,
      labels: mergedLabels,
      pushedCount: labelsToPush.length + ideasToPush.length,
      pulledCount,
      syncedAt,
    },
  };
}
