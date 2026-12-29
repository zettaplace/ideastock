/**
 * IdeaStock - Cross-Environment Speech Recognition Adapter
 *
 * 1. Android / iOS Development Build: `expo-speech-recognition` のネイティブ音声認識（ja-JP）を使用
 * 2. Web ブラウザ: Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`) を使用
 * 3. Expo Go / エミュレータ等（ネイティブモジュール未リンク時）: リアルタイム音声ストリーミングのモック体験を提供
 */

import { Platform } from "react-native";

export type SpeechEngineType = "native" | "web" | "mock";

export interface SpeechSessionCallbacks {
  onInterim: (transcript: string) => void;
  onFinal: (transcript: string) => void;
  onError: (message: string) => void;
}

export interface SpeechSessionController {
  engine: SpeechEngineType;
  stop: () => void;
  cancel: () => void;
}

export const MOCK_VOICE_SAMPLES: string[] = [
  "えーと、アプリ開発のアイデア。通勤中に片手で読めるニュース要約アプリがほしい。",
  "あー、あのー、仕事効率化のアイデアなんですけど、毎日の終業5分前に今日やったことを声で30秒話すだけで日報の下書きを自動作成してくれるツール。",
  "うーん、暮らしのメモ。週末にスーパーへ行く前に、冷蔵庫の残り食材から買い足すものだけLINEに送ってくれる仕組みがあると便利。",
  "えっと、読書メモ。本を読んでいて心に残ったページを写真に撮ると、自動で要点3行にまとめて振り返り通知してくれる機能。",
];

interface ExpoSpeechNativeModule {
  requestPermissionsAsync: () => Promise<{ granted: boolean }>;
  start: (options: { lang: string; interimResults: boolean; continuous?: boolean }) => void;
  stop: () => void;
  abort?: () => void;
  addListener?: (eventName: string, listener: (event: Record<string, unknown>) => void) => { remove: () => void };
}

function tryLoadNativeSpeechModule(): ExpoSpeechNativeModule | null {
  if (Platform.OS === "web") {
    return null;
  }
  try {
    // Expo Go ではネイティブモジュールが存在しないため安全に動的ロード
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const mod = require("expo-speech-recognition") as {
      ExpoSpeechRecognitionModule?: ExpoSpeechNativeModule;
    };
    const native = mod?.ExpoSpeechRecognitionModule;
    if (native && typeof native.start === "function" && typeof native.requestPermissionsAsync === "function") {
      return native;
    }
    return null;
  } catch {
    return null;
  }
}

interface WebSpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

function getWebSpeechConstructor(): (new () => WebSpeechRecognitionInstance) | null {
  if (Platform.OS !== "web" || typeof window === "undefined") {
    return null;
  }
  const win = window as unknown as Record<string, unknown>;
  const ctor = (win.SpeechRecognition || win.webkitSpeechRecognition) as
    | (new () => WebSpeechRecognitionInstance)
    | undefined;
  return typeof ctor === "function" ? ctor : null;
}

export function detectAvailableSpeechEngine(): SpeechEngineType {
  if (tryLoadNativeSpeechModule()) return "native";
  if (getWebSpeechConstructor()) return "web";
  return "mock";
}

let mockSampleCursor = 0;

/**
 * 音声認識セッションを開始する。
 * forceMock=true の場合、または実機ネイティブ音声モジュールがない場合はモックストリーミングを起動。
 */
export async function startSpeechCapture(
  callbacks: SpeechSessionCallbacks,
  options: { forceMock?: boolean; sampleIndex?: number } = {}
): Promise<SpeechSessionController> {
  if (!options.forceMock) {
    // 1. Android / iOS ネイティブ音声認識
    const nativeMod = tryLoadNativeSpeechModule();
    if (nativeMod) {
      try {
        const perm = await nativeMod.requestPermissionsAsync();
        if (!perm.granted) {
          callbacks.onError("マイクまたは音声認識の権限が許可されていません。端末の設定から許可してください。");
          return { engine: "native", stop: () => {}, cancel: () => {} };
        }

        let latestTranscript = "";
        let finalized = false;
        const subscriptions: Array<{ remove: () => void }> = [];

        const cleanup = () => {
          subscriptions.forEach((s) => {
            try {
              s.remove();
            } catch {
              // ignore
            }
          });
          subscriptions.length = 0;
        };

        if (typeof nativeMod.addListener === "function") {
          subscriptions.push(
            nativeMod.addListener("result", (event) => {
              const results = event.results as Array<{ transcript?: string }> | undefined;
              const transcript = results?.[0]?.transcript || "";
              if (transcript) {
                latestTranscript = transcript;
                callbacks.onInterim(transcript);
              }
            })
          );
          subscriptions.push(
            nativeMod.addListener("end", () => {
              cleanup();
              if (!finalized) {
                finalized = true;
                callbacks.onFinal(latestTranscript);
              }
            })
          );
          subscriptions.push(
            nativeMod.addListener("error", (event) => {
              cleanup();
              if (!finalized) {
                finalized = true;
                callbacks.onError(String(event.message || event.error || "音声認識でエラーが発生しました。"));
              }
            })
          );
        }

        nativeMod.start({ lang: "ja-JP", interimResults: true, continuous: true });

        return {
          engine: "native",
          stop: () => {
            try {
              nativeMod.stop();
            } catch {
              // ignore
            }
          },
          cancel: () => {
            finalized = true;
            cleanup();
            try {
              nativeMod.abort?.();
            } catch {
              // ignore
            }
          },
        };
      } catch {
        // Expo Go等でネイティブ呼び出し失敗時は自動でモックへフォールバック
      }
    }

    // 2. Web Speech API
    const WebSpeech = getWebSpeechConstructor();
    if (WebSpeech) {
      const recognition = new WebSpeech();
      recognition.lang = "ja-JP";
      recognition.interimResults = true;
      recognition.continuous = true;

      let latestTranscript = "";
      let cancelled = false;

      recognition.onresult = (event) => {
        let combined = "";
        for (let i = 0; i < event.results.length; i += 1) {
          combined += event.results[i][0].transcript;
        }
        latestTranscript = combined.trim();
        callbacks.onInterim(latestTranscript);
      };

      recognition.onerror = (event) => {
        if (!cancelled) {
          callbacks.onError(`音声認識エラー (${event.error})。モック音声またはテキスト入力をお試しください。`);
        }
      };

      recognition.onend = () => {
        if (!cancelled) {
          callbacks.onFinal(latestTranscript);
        }
      };

      recognition.start();

      return {
        engine: "web",
        stop: () => {
          try {
            recognition.stop();
          } catch {
            // ignore
          }
        },
        cancel: () => {
          cancelled = true;
          try {
            recognition.abort();
          } catch {
            // ignore
          }
        },
      };
    }
  }

  // 3. モック音声ストリーミング（Expo Go / ローカル即動作確認用）
  const idx =
    typeof options.sampleIndex === "number"
      ? options.sampleIndex % MOCK_VOICE_SAMPLES.length
      : mockSampleCursor++ % MOCK_VOICE_SAMPLES.length;
  const fullText = MOCK_VOICE_SAMPLES[idx];
  const chunks = fullText.match(/.{1,4}/g) || [fullText];

  let cursor = 0;
  let currentText = "";
  let stopped = false;

  const timer = setInterval(() => {
    if (stopped) return;
    if (cursor < chunks.length) {
      currentText += chunks[cursor];
      cursor += 1;
      callbacks.onInterim(currentText);
    } else {
      clearInterval(timer);
      stopped = true;
      callbacks.onFinal(currentText);
    }
  }, 160);

  return {
    engine: "mock",
    stop: () => {
      if (stopped) return;
      stopped = true;
      clearInterval(timer);
      callbacks.onFinal(currentText || fullText);
    },
    cancel: () => {
      stopped = true;
      clearInterval(timer);
    },
  };
}
