/**
 * IdeaStock - AI Parsing Service (Gemini API / Backend Proxy / Local Mock)
 *
 * 実運用を見据えたAPI連携構造（プロキシ経由またはGemini直接呼び出し）を備えつつ、
 * APIキー未設定時やオフライン時は自動でローカルモックパーサーへフォールバックします。
 */

import {
  buildIdeaParserUserPrompt,
  IDEA_PARSER_RESPONSE_SCHEMA,
  IDEA_PARSER_SYSTEM_INSTRUCTION,
} from "../prompts/ideaParserPrompt";
import { LABEL_COLOR_PALETTE, pickNextPastelColor } from "../theme/colors";
import { InputSource, Label, LabelColorKey, ParsedIdeaCandidate, SuggestedLabel } from "../types/idea";
import { runMockIdeaParser } from "./mockParser";

const VALID_COLOR_KEYS = new Set<string>(LABEL_COLOR_PALETTE.map((c) => c.key));
const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

export interface ParseIdeaOptions {
  forceMock?: boolean;
}

export interface AIConfigStatus {
  mode: "proxy" | "gemini" | "mock";
  model: string;
  hasApiKey: boolean;
  hasProxyUrl: boolean;
}

export function getAIConfigStatus(forceMock = false): AIConfigStatus {
  const envMode = (process.env.EXPO_PUBLIC_AI_MODE || "auto").trim().toLowerCase();
  const apiKey = (process.env.EXPO_PUBLIC_GEMINI_API_KEY || "").trim();
  const proxyUrl = (process.env.EXPO_PUBLIC_API_BASE_URL || "").trim();
  const model = (process.env.EXPO_PUBLIC_GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim() || DEFAULT_GEMINI_MODEL;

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
      : rawInput.trim().slice(0, 26);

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
  rawInput: string,
  existingLabels: Label[],
  source: InputSource,
  apiKey: string,
  model: string
): Promise<ParsedIdeaCandidate> {
  const userPrompt = buildIdeaParserUserPrompt(rawInput, existingLabels, source);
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
          parts: [{ text: userPrompt }],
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
  return normalizeAIResponse(parsed, rawInput, existingLabels, "gemini", model);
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
      existingLabels: existingLabels.map((l) => ({ id: l.id, name: l.name, colorKey: l.colorKey })),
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
 * 自然言語のアイデア入力をAI（またはモック）で解析し、保存候補を返す。
 */
export async function parseIdeaInput(
  rawInput: string,
  existingLabels: Label[],
  source: InputSource,
  options: ParseIdeaOptions = {}
): Promise<ParsedIdeaCandidate> {
  const status = getAIConfigStatus(options.forceMock);

  if (status.mode === "mock") {
    // 処理中の自然なフィードバックを見せるため短い待機
    await new Promise((resolve) => setTimeout(resolve, 420));
    return runMockIdeaParser(rawInput, existingLabels);
  }

  try {
    if (status.mode === "proxy") {
      const proxyUrl = (process.env.EXPO_PUBLIC_API_BASE_URL || "").trim();
      return await callBackendProxy(rawInput, existingLabels, source, proxyUrl);
    }
    const apiKey = (process.env.EXPO_PUBLIC_GEMINI_API_KEY || "").trim();
    return await callGeminiDirect(rawInput, existingLabels, source, apiKey, status.model);
  } catch (err) {
    // オフライン時・APIエラー時もユーザーのひらめきを絶対に止めないようモックへ安全フォールバック
    console.warn("[IdeaStock] AI API呼び出しに失敗したためローカルモックへフォールバック:", err);
    return runMockIdeaParser(rawInput, existingLabels);
  }
}
