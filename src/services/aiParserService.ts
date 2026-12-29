/**
 * IdeaStock - AI Parsing Service (Gemini API / Backend Proxy / Local Mock)
 *
 * - 端末ローカル（AsyncStorage）に保存された Gemini API キーまたは環境変数を使用
 * - テキスト解析に加えて、MediaRecorder で録音した音声の直接マルチモーダル解析にも対応
 * - APIキー未設定時やオフライン時はローカルモックパーサーへ安全フォールバック
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  buildIdeaParserUserPrompt,
  IDEA_PARSER_RESPONSE_SCHEMA,
  IDEA_PARSER_SYSTEM_INSTRUCTION,
} from "../prompts/ideaParserPrompt";
import { LABEL_COLOR_PALETTE, pickNextPastelColor } from "../theme/colors";
import {
  InputSource,
  Label,
  LabelColorKey,
  ParsedIdeaCandidate,
  SuggestedLabel,
} from "../types/idea";
import { runMockIdeaParser } from "./mockParser";
import { RecordedAudioPayload } from "./speechService";

const STORAGE_KEYS = {
  GEMINI_KEY: "@ideastock/v1/gemini_api_key",
  GEMINI_MODEL: "@ideastock/v1/gemini_model",
} as const;

const VALID_COLOR_KEYS = new Set<string>(LABEL_COLOR_PALETTE.map((c) => c.key));
export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
export const AVAILABLE_GEMINI_MODELS = [
  { id: "gemini-3.5-flash-lite", label: "gemini-3.5-flash-lite（推奨・高速＆音声対応）" },
  { id: "gemini-3.5-flash", label: "gemini-3.5-flash（高精度バランス）" },
  { id: "gemini-3.6-flash", label: "gemini-3.6-flash（次世代Flash）" },
] as const;

export interface LocalAICredentials {
  apiKey: string;
  model: string;
}

export interface ParseIdeaOptions {
  forceMock?: boolean;
  runtimeApiKey?: string;
  runtimeModel?: string;
}

export interface AIConfigStatus {
  mode: "proxy" | "gemini" | "mock";
  model: string;
  hasApiKey: boolean;
  hasProxyUrl: boolean;
}

export async function loadLocalAICredentials(): Promise<LocalAICredentials> {
  const [[, key], [, model]] = await AsyncStorage.multiGet([
    STORAGE_KEYS.GEMINI_KEY,
    STORAGE_KEYS.GEMINI_MODEL,
  ]);
  return {
    apiKey: (key || "").trim(),
    model: (model || "").trim() || DEFAULT_GEMINI_MODEL,
  };
}

export async function saveLocalAICredentials(
  apiKey: string,
  model: string
): Promise<LocalAICredentials> {
  const cleanedKey = apiKey.trim();
  const cleanedModel = model.trim() || DEFAULT_GEMINI_MODEL;
  if (cleanedKey) {
    await AsyncStorage.setItem(STORAGE_KEYS.GEMINI_KEY, cleanedKey);
  } else {
    await AsyncStorage.removeItem(STORAGE_KEYS.GEMINI_KEY);
  }
  await AsyncStorage.setItem(STORAGE_KEYS.GEMINI_MODEL, cleanedModel);
  return { apiKey: cleanedKey, model: cleanedModel };
}

export function getAIConfigStatus(
  forceMock = false,
  runtimeApiKey = "",
  runtimeModel = ""
): AIConfigStatus {
  const envMode = (process.env.EXPO_PUBLIC_AI_MODE || "auto").trim().toLowerCase();
  const apiKey = runtimeApiKey.trim() || (process.env.EXPO_PUBLIC_GEMINI_API_KEY || "").trim();
  const proxyUrl = (process.env.EXPO_PUBLIC_API_BASE_URL || "").trim();
  const model =
    runtimeModel.trim() ||
    (process.env.EXPO_PUBLIC_GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim() ||
    DEFAULT_GEMINI_MODEL;

  const hasApiKey = Boolean(apiKey);
  const hasProxyUrl = Boolean(proxyUrl);

  if (forceMock || envMode === "mock") {
    return { mode: "mock", model: "local-mock-parser", hasApiKey, hasProxyUrl };
  }
  if (envMode === "proxy" || (envMode === "auto" && hasProxyUrl)) {
    return { mode: "proxy", model, hasApiKey, hasProxyUrl };
  }
  if (envMode === "gemini" || (envMode === "auto" && hasApiKey)) {
    return { mode: "gemini", model, hasApiKey, hasProxyUrl };
  }
  return { mode: "mock", model: "local-mock-parser", hasApiKey, hasProxyUrl };
}

function normalizeColorKey(raw: unknown, fallbackIndex: number): LabelColorKey {
  if (typeof raw === "string" && VALID_COLOR_KEYS.has(raw)) {
    return raw as LabelColorKey;
  }
  return pickNextPastelColor(fallbackIndex);
}

function normalizeAIResponse(
  rawJson: Record<string, unknown>,
  rawInput: string,
  existingLabels: Label[],
  parserMode: "gemini" | "proxy",
  modelName: string
): ParsedIdeaCandidate {
  const existingMap = new Map<string, Label>();
  for (const label of existingLabels) {
    existingMap.set(label.name.trim().toLowerCase(), label);
  }

  const title =
    typeof rawJson.title === "string" && rawJson.title.trim()
      ? rawJson.title.trim()
      : rawInput.trim().slice(0, 26) || "音声メモ";

  const body =
    typeof rawJson.body === "string" && rawJson.body.trim()
      ? rawJson.body.trim()
      : rawInput.trim();

  const removedFillers = Array.isArray(rawJson.removed_fillers)
    ? rawJson.removed_fillers
        .map((item) => (typeof item === "string" ? item.trim() : ""))
        .filter(Boolean)
    : [];

  const rawSuggested = Array.isArray(rawJson.suggested_labels) ? rawJson.suggested_labels : [];
  const seen = new Set<string>();
  const suggestedLabels: SuggestedLabel[] = [];

  rawSuggested.forEach((entry, idx) => {
    if (!entry || typeof entry !== "object") return;
    const record = entry as Record<string, unknown>;
    const name = typeof record.name === "string" ? record.name.trim() : "";
    if (!name) return;
    const key = name.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);

    const matched = existingMap.get(key);
    suggestedLabels.push({
      name: matched ? matched.name : name,
      isExisting: Boolean(matched),
      matchedLabelId: matched?.id,
      suggestedColorKey: matched
        ? matched.colorKey
        : normalizeColorKey(record.suggested_color, existingLabels.length + idx),
      reason: typeof record.reason === "string" ? record.reason.trim() : undefined,
    });
  });

  return {
    title,
    body,
    suggestedLabels: suggestedLabels.slice(0, 4),
    removedFillers,
    rawInput,
    parserMode,
    modelName,
  };
}

async function callGeminiDirect(
  parts: Array<Record<string, unknown>>,
  rawInputForFallback: string,
  existingLabels: Label[],
  apiKey: string,
  model: string
): Promise<ParsedIdeaCandidate> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: IDEA_PARSER_SYSTEM_INSTRUCTION }],
      },
      contents: [
        {
          role: "user",
          parts,
        },
      ],
      generationConfig: {
        temperature: 0.25,
        topP: 0.9,
        responseMimeType: "application/json",
        responseSchema: IDEA_PARSER_RESPONSE_SCHEMA,
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`Gemini API HTTP ${response.status}`);
  }

  const data = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };

  const text = (data.candidates?.[0]?.content?.parts || [])
    .map((p) => p.text || "")
    .join("")
    .trim();

  if (!text) {
    throw new Error("Empty Gemini response");
  }

  const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const parsed = JSON.parse(cleaned) as Record<string, unknown>;
  return normalizeAIResponse(parsed, rawInputForFallback, existingLabels, "gemini", model);
}

async function callBackendProxy(
  rawInput: string,
  existingLabels: Label[],
  source: InputSource,
  proxyBaseUrl: string
): Promise<ParsedIdeaCandidate> {
  const endpoint = `${proxyBaseUrl.replace(/\/+$/, "")}/api/parse-idea`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      rawInput,
      source,
      existingLabels: existingLabels.map((l) => ({
        id: l.id,
        name: l.name,
        colorKey: l.colorKey,
      })),
      systemInstruction: IDEA_PARSER_SYSTEM_INSTRUCTION,
      responseSchema: IDEA_PARSER_RESPONSE_SCHEMA,
    }),
  });

  if (!response.ok) {
    throw new Error(`Proxy API HTTP ${response.status}`);
  }

  const parsed = (await response.json()) as Record<string, unknown>;
  return normalizeAIResponse(parsed, rawInput, existingLabels, "proxy", "backend-proxy");
}

/**
 * テキストまたは音声文字起こし結果を AI（またはモック）で解析し、保存候補を返す。
 */
export async function parseIdeaInput(
  rawInput: string,
  existingLabels: Label[],
  source: InputSource,
  options: ParseIdeaOptions = {}
): Promise<ParsedIdeaCandidate> {
  const status = getAIConfigStatus(
    options.forceMock,
    options.runtimeApiKey,
    options.runtimeModel
  );

  if (status.mode === "mock") {
    await new Promise((resolve) => setTimeout(resolve, 350));
    return runMockIdeaParser(rawInput, existingLabels);
  }

  try {
    if (status.mode === "proxy") {
      const proxyUrl = (process.env.EXPO_PUBLIC_API_BASE_URL || "").trim();
      return await callBackendProxy(rawInput, existingLabels, source, proxyUrl);
    }
    const apiKey =
      (options.runtimeApiKey || "").trim() ||
      (process.env.EXPO_PUBLIC_GEMINI_API_KEY || "").trim();
    const userPrompt = buildIdeaParserUserPrompt(rawInput, existingLabels, source);
    return await callGeminiDirect(
      [{ text: userPrompt }],
      rawInput,
      existingLabels,
      apiKey,
      status.model
    );
  } catch (err) {
    console.warn("[IdeaStock] AI API呼び出しに失敗したためローカルモックへフォールバック:", err);
    return runMockIdeaParser(rawInput, existingLabels);
  }
}

/**
 * MediaRecorder で録音した実音声を Gemini マルチモーダルで直接文字起こし＆構造化解析する。
 */
export async function parseRecordedAudio(
  audio: RecordedAudioPayload,
  existingLabels: Label[],
  options: ParseIdeaOptions = {}
): Promise<ParsedIdeaCandidate> {
  const status = getAIConfigStatus(
    options.forceMock,
    options.runtimeApiKey,
    options.runtimeModel
  );
  const apiKey =
    (options.runtimeApiKey || "").trim() ||
    (process.env.EXPO_PUBLIC_GEMINI_API_KEY || "").trim();

  if (!apiKey || status.mode === "mock") {
    throw new Error(
      "このブラウザでは録音音声を解析するために Gemini API キーが必要です。右上のAI設定からキーを入力するか、Chrome / Safari ブラウザをご利用ください。"
    );
  }

  const cleanMime = audio.mimeType.split(";")[0].trim() || "audio/webm";
  const prompt = buildIdeaParserUserPrompt(
    "（添付の日本語音声を正確に文字起こしし、フィラーを取り除いてタイトル・本文・推奨ラベルを抽出してください）",
    existingLabels,
    "voice"
  );

  return callGeminiDirect(
    [
      {
        inlineData: {
          mimeType: cleanMime,
          data: audio.base64,
        },
      },
      { text: prompt },
    ],
    "（音声録音から生成）",
    existingLabels,
    apiKey,
    status.model
  );
}
