/**
 * IdeaStock - Production Speech Recognition & Audio Capture Service
 *
 * 実運用向けに「実マイク優先」で以下を自動選択します:
 * 1. Android / iOS Development Build: `expo-speech-recognition`（ネイティブ音声認識 ja-JP）
 * 2. PC / スマホ ブラウザ（Chrome / Edge / Safari）: Web Speech API（ja-JP）
 *    ※ Android Chrome の連続認識での重複文字バグを回避する resultIndex ベースの堅牢な結合処理を搭載
 * 3. Web Speech API 非対応ブラウザ: `MediaRecorder` による実音声録音（Gemini 音声直接解析用）
 * 4. 明示的に「デモ音声で試す」を押したときのみモック音声ストリーミングを使用
 */

import { Platform } from "react-native";

export type SpeechEngineType = "native" | "web" | "audio-recorder" | "mock";

export interface RecordedAudioPayload {
  base64: string;
  mimeType: string;
}

export interface SpeechSessionCallbacks {
  onInterim: (transcript: string) => void;
  onFinal: (transcript: string) => void;
  onAudioCaptured?: (audio: RecordedAudioPayload) => void;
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
  addListener?: (
    eventName: string,
    listener: (event: Record<string, unknown>) => void
  ) => { remove: () => void };
}

function tryLoadNativeSpeechModule(): ExpoSpeechNativeModule | null {
  if (Platform.OS === "web") {
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const mod = require("expo-speech-recognition") as {
      ExpoSpeechRecognitionModule?: ExpoSpeechNativeModule;
    };
    const native = mod?.ExpoSpeechRecognitionModule;
    if (
      native &&
      typeof native.start === "function" &&
      typeof native.requestPermissionsAsync === "function"
    ) {
      return native;
    }
    return null;
  } catch {
    return null;
  }
}

interface WebSpeechResultItem {
  0: { transcript: string };
  isFinal: boolean;
}

interface WebSpeechRecognitionEvent {
  resultIndex: number;
  results: ArrayLike<WebSpeechResultItem>;
}

interface WebSpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: WebSpeechRecognitionEvent) => void) | null;
  onerror: ((event: { error: string; message?: string }) => void) | null;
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

function canUseWebAudioRecorder(): boolean {
  if (Platform.OS !== "web" || typeof navigator === "undefined" || typeof window === "undefined") {
    return false;
  }
  const win = window as unknown as Record<string, unknown>;
  return Boolean(navigator.mediaDevices?.getUserMedia && typeof win.MediaRecorder === "function");
}

function translateWebSpeechError(errorCode: string): string {
  switch (errorCode) {
    case "not-allowed":
    case "service-not-allowed":
      return "マイクの使用が許可されていません。ブラウザのアドレスバー付近の権限設定からマイクを許可してください。";
    case "audio-capture":
      return "マイクが検出できませんでした。端末のマイク接続や設定を確認してください。";
    case "no-speech":
      return "音声が検出されませんでした。マイクに近づいてもう一度話しかけてください。";
    case "network":
      return "音声認識サービスへの接続に失敗しました。通信環境をご確認ください。";
    default:
      return `音声認識でエラーが発生しました（${errorCode}）。もう一度お試しいただくか、テキスト入力をご利用ください。`;
  }
}

function isAndroidWebBrowser(): boolean {
  if (Platform.OS !== "web" || typeof navigator === "undefined") return false;
  return /Android/i.test(navigator.userAgent || "");
}

export function detectAvailableSpeechEngine(): SpeechEngineType {
  if (tryLoadNativeSpeechModule()) return "native";
  if (getWebSpeechConstructor()) return "web";
  if (canUseWebAudioRecorder()) return "audio-recorder";
  return "mock";
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("録音データの変換に失敗しました。"));
    reader.onloadend = () => {
      const result = String(reader.result || "");
      const base64 = result.includes(",") ? result.split(",")[1] : result;
      resolve(base64);
    };
    reader.readAsDataURL(blob);
  });
}

let mockSampleCursor = 0;

/**
 * 音声入力セッションを開始する。
 * デフォルトでは常に実マイク（ネイティブ → Web Speech API → MediaRecorder）を使用します。
 */
export async function startSpeechCapture(
  callbacks: SpeechSessionCallbacks,
  options: { useMockDemo?: boolean; preferAudioRecorder?: boolean; sampleIndex?: number } = {}
): Promise<SpeechSessionController> {
  if (!options.useMockDemo) {
    // 1. Android / iOS ネイティブ音声認識
    const nativeMod = tryLoadNativeSpeechModule();
    if (nativeMod) {
      try {
        const perm = await nativeMod.requestPermissionsAsync();
        if (!perm.granted) {
          callbacks.onError(
            "マイクまたは音声認識の権限が許可されていません。端末の設定からマイク権限を許可してください。"
          );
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
                callbacks.onError(
                  String(event.message || event.error || "音声認識でエラーが発生しました。")
                );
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
        // ネイティブ起動失敗時は次のエンジンへフォールバック
      }
    }

    // 2. Web Speech API（PC Chrome / Android Chrome / Edge / Safari）
    const WebSpeech = !options.preferAudioRecorder ? getWebSpeechConstructor() : null;
    if (WebSpeech) {
      let stoppedByUser = false;
      let cancelled = false;
      let finalized = false;
      let committedText = "";
      let currentInterim = "";
      let activeRecognition: WebSpeechRecognitionInstance | null = null;
      const androidWeb = isAndroidWebBrowser();

      const buildDisplayText = () => `${committedText}${currentInterim}`.trim();

      const finishOnce = () => {
        if (finalized || cancelled) return;
        finalized = true;
        callbacks.onFinal(buildDisplayText());
      };

      const startRecognitionLoop = () => {
        const recognition = new WebSpeech();
        activeRecognition = recognition;
        recognition.lang = "ja-JP";
        recognition.interimResults = true;
        // Android Chrome では continuous=true で重複文字が出やすいため false + 自動再開にする
        recognition.continuous = !androidWeb;
        recognition.maxAlternatives = 1;

        recognition.onresult = (event) => {
          let sessionFinal = "";
          let sessionInterim = "";

          if (androidWeb) {
            // Android Chrome では1セッションごとに最新結果を読むと重複しない
            for (let i = event.resultIndex; i < event.results.length; i += 1) {
              const seg = event.results[i][0]?.transcript || "";
              if (event.results[i].isFinal) {
                sessionFinal += seg;
              } else {
                sessionInterim += seg;
              }
            }
            if (sessionFinal) {
              committedText = `${committedText}${committedText ? " " : ""}${sessionFinal.trim()}`;
              currentInterim = "";
            } else {
              currentInterim = sessionInterim;
            }
          } else {
            let fullFinal = "";
            let fullInterim = "";
            for (let i = 0; i < event.results.length; i += 1) {
              const seg = event.results[i][0]?.transcript || "";
              if (event.results[i].isFinal) {
                fullFinal += seg;
              } else {
                fullInterim += seg;
              }
            }
            committedText = fullFinal;
            currentInterim = fullInterim;
          }

          callbacks.onInterim(buildDisplayText());
        };

        recognition.onerror = (event) => {
          if (cancelled) return;
          // ユーザー停止直後の aborted や一時的な無音はエラー扱いしない
          if (event.error === "aborted" && stoppedByUser) {
            finishOnce();
            return;
          }
          if (event.error === "no-speech" && buildDisplayText().length > 0) {
            return;
          }
          finalized = true;
          callbacks.onError(translateWebSpeechError(event.error));
        };

        recognition.onend = () => {
          if (cancelled || finalized) return;
          // Android Chrome で無音区切りにより自動終了した場合、ユーザーが止めるまで継続
          if (!stoppedByUser && androidWeb) {
            try {
              startRecognitionLoop();
              return;
            } catch {
              // 再開できなければそのまま確定
            }
          }
          finishOnce();
        };

        try {
          recognition.start();
        } catch (err) {
          finalized = true;
          callbacks.onError(
            err instanceof Error
              ? `音声認識を開始できませんでした: ${err.message}`
              : "音声認識を開始できませんでした。"
          );
        }
      };

      startRecognitionLoop();

      return {
        engine: "web",
        stop: () => {
          stoppedByUser = true;
          try {
            activeRecognition?.stop();
          } catch {
            // ignore
          }
          // stop() 後に onend が遅れる環境でも確実に完了させる安全タイマー
          setTimeout(() => {
            finishOnce();
          }, 450);
        },
        cancel: () => {
          cancelled = true;
          stoppedByUser = true;
          try {
            activeRecognition?.abort();
          } catch {
            // ignore
          }
        },
      };
    }

    // 3. MediaRecorder 実マイク録音（Web Speech 非対応ブラウザ or Gemini 音声直接解析用）
    if (canUseWebAudioRecorder()) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mimeCandidates = [
          "audio/webm;codecs=opus",
          "audio/webm",
          "audio/mp4",
          "audio/ogg",
        ];
        const chosenMime =
          mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || "";

        const recorder = chosenMime
          ? new MediaRecorder(stream, { mimeType: chosenMime })
          : new MediaRecorder(stream);

        const chunks: Blob[] = [];
        let cancelled = false;
        let seconds = 0;
        const tickTimer = setInterval(() => {
          seconds += 1;
          callbacks.onInterim(`🎙 録音中...（${seconds}秒）話し終えたら「終了してAI整形」を押してください`);
        }, 1000);

        const stopTracks = () => {
          clearInterval(tickTimer);
          stream.getTracks().forEach((t) => t.stop());
        };

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            chunks.push(ev.data);
          }
        };

        recorder.onstop = async () => {
          stopTracks();
          if (cancelled) return;
          try {
            const mimeType = recorder.mimeType || chosenMime || "audio/webm";
            const blob = new Blob(chunks, { type: mimeType });
            const base64 = await blobToBase64(blob);
            if (callbacks.onAudioCaptured) {
              callbacks.onAudioCaptured({ base64, mimeType });
            } else {
              callbacks.onError("音声解析コールバックが設定されていません。");
            }
          } catch (err) {
            callbacks.onError(
              err instanceof Error ? err.message : "録音データの処理に失敗しました。"
            );
          }
        };

        recorder.start();
        callbacks.onInterim("🎙 録音を開始しました。そのまま話しかけてください…");

        return {
          engine: "audio-recorder",
          stop: () => {
            if (recorder.state !== "inactive") {
              recorder.stop();
            }
          },
          cancel: () => {
            cancelled = true;
            if (recorder.state !== "inactive") {
              recorder.stop();
            } else {
              stopTracks();
            }
          },
        };
      } catch {
        callbacks.onError(
          "マイクへのアクセスが許可されていません。ブラウザの設定からマイクを許可してください。"
        );
        return { engine: "audio-recorder", stop: () => {}, cancel: () => {} };
      }
    }
  }

  // 4. モック音声デモ（明示的にデモを選んだ場合、またはマイク非対応環境）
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
