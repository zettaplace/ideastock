/**
 * IdeaStock - Quick Capture Sheet (Voice & Text -> AI Polish & Label Suggestion -> 1-Tap Save)
 *
 * 「思いついてから保存するまでのスピード」を最優先したボトムシート。
 * - 音声モード: 開いた瞬間に録音・文字起こしを開始 → 終了と同時にAI整形＆ラベル付与 → ワンタップで確定
 * - テキストモード: オートフォーカスで即入力 →「そのまま保存」or「AIで整形＆ラベル提案」を選択可能
 */

import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as Haptics from "expo-haptics";
import { Ionicons } from "@expo/vector-icons";
import { AppTheme, pickNextPastelColor } from "../theme/colors";
import {
  InputSource,
  Label,
  LabelColorKey,
  ParsedIdeaCandidate,
  SuggestedLabel,
} from "../types/idea";
import { parseIdeaInput, parseRecordedAudio } from "../services/aiParserService";
import {
  MOCK_VOICE_SAMPLES,
  RecordedAudioPayload,
  SpeechEngineType,
  SpeechSessionController,
  startSpeechCapture,
} from "../services/speechService";
import { LabelBadge } from "./LabelBadge";

export interface SaveCapturedIdeaPayload {
  title: string;
  body: string;
  rawTranscript?: string;
  source: InputSource;
  selectedExistingLabelIds: string[];
  newLabelsToCreate: Array<{ name: string; colorKey: LabelColorKey }>;
}

interface QuickCaptureSheetProps {
  visible: boolean;
  initialMode: InputSource;
  existingLabels: Label[];
  forceMockAI: boolean;
  runtimeApiKey: string;
  runtimeModel: string;
  theme: AppTheme;
  onClose: () => void;
  onSave: (payload: SaveCapturedIdeaPayload) => void;
}

type CapturePhase = "listening" | "typing" | "parsing" | "review";

export function IdeaQuickCaptureSheet({
  visible,
  initialMode,
  existingLabels,
  forceMockAI,
  runtimeApiKey,
  runtimeModel,
  theme,
  onClose,
  onSave,
}: QuickCaptureSheetProps) {
  const [phase, setPhase] = useState<CapturePhase>("typing");
  const [source, setSource] = useState<InputSource>(initialMode);
  const [speechEngine, setSpeechEngine] = useState<SpeechEngineType>("mock");
  const [rawText, setRawText] = useState("");
  const [speechError, setSpeechError] = useState<string | null>(null);

  // Review candidate state
  const [candidate, setCandidate] = useState<ParsedIdeaCandidate | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [selectedExistingIds, setSelectedExistingIds] = useState<string[]>([]);
  const [selectedNewLabels, setSelectedNewLabels] = useState<
    Array<{ name: string; colorKey: LabelColorKey }>
  >([]);
  const [customNewLabel, setCustomNewLabel] = useState("");

  const controllerRef = useRef<SpeechSessionController | null>(null);
  const pulseAnim = useRef(new Animated.Value(1)).current;

  const stopSpeechSafely = (cancelOnly: boolean) => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    controllerRef.current = null;
    if (cancelOnly) {
      ctrl.cancel();
    } else {
      ctrl.stop();
    }
  };

  useEffect(() => {
    if (!visible) {
      stopSpeechSafely(true);
      return;
    }

    setSource(initialMode);
    setRawText("");
    setSpeechError(null);
    setCandidate(null);
    setTitle("");
    setBody("");
    setSelectedExistingIds([]);
    setSelectedNewLabels([]);
    setCustomNewLabel("");

    if (initialMode === "voice") {
      beginVoiceCapture();
    } else {
      setPhase("typing");
    }

    return () => {
      stopSpeechSafely(true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, initialMode]);

  useEffect(() => {
    if (phase !== "listening") {
      pulseAnim.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.18,
          duration: 700,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 700,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [phase, pulseAnim]);

  const applyParsedCandidate = (parsed: ParsedIdeaCandidate) => {
    setCandidate(parsed);
    setTitle(parsed.title);
    setBody(parsed.body);

    const matchedIds: string[] = [];
    const proposedNew: Array<{ name: string; colorKey: LabelColorKey }> = [];

    parsed.suggestedLabels.forEach((sl: SuggestedLabel) => {
      if (sl.isExisting && sl.matchedLabelId) {
        if (!matchedIds.includes(sl.matchedLabelId)) {
          matchedIds.push(sl.matchedLabelId);
        }
      } else if (!proposedNew.some((n) => n.name === sl.name)) {
        proposedNew.push({ name: sl.name, colorKey: sl.suggestedColorKey });
      }
    });

    setSelectedExistingIds(matchedIds);
    setSelectedNewLabels(proposedNew);
    setPhase("review");
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  };

  const runAIParsing = async (inputText: string, inputSource: InputSource) => {
    const trimmed = inputText.trim();
    if (!trimmed) {
      setPhase("typing");
      setSpeechError("音声が聞き取れませんでした。もう一度話すか、テキストで入力してください。");
      return;
    }

    setPhase("parsing");
    const parsed = await parseIdeaInput(trimmed, existingLabels, inputSource, {
      forceMock: forceMockAI,
      runtimeApiKey,
      runtimeModel,
    });
    applyParsedCandidate(parsed);
  };

  const runAudioParsing = async (audio: RecordedAudioPayload) => {
    setPhase("parsing");
    try {
      const parsed = await parseRecordedAudio(audio, existingLabels, {
        forceMock: forceMockAI,
        runtimeApiKey,
        runtimeModel,
      });
      setRawText(parsed.body);
      applyParsedCandidate(parsed);
    } catch (err) {
      setSpeechError(
        err instanceof Error ? err.message : "録音音声の解析に失敗しました。"
      );
      setPhase("typing");
    }
  };

  const beginVoiceCapture = async (options?: {
    useMockDemo?: boolean;
    sampleIndex?: number;
  }) => {
    stopSpeechSafely(true);
    setSpeechError(null);
    setRawText("");
    setSource("voice");
    setPhase("listening");
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});

    const controller = await startSpeechCapture(
      {
        onInterim: (transcript) => {
          setRawText(transcript);
        },
        onFinal: (finalTranscript) => {
          controllerRef.current = null;
          setRawText(finalTranscript);
          runAIParsing(finalTranscript, "voice");
        },
        onAudioCaptured: (audio) => {
          controllerRef.current = null;
          runAudioParsing(audio);
        },
        onError: (msg) => {
          controllerRef.current = null;
          setSpeechError(msg);
          setPhase("typing");
        },
      },
      {
        useMockDemo: Boolean(options?.useMockDemo),
        sampleIndex: options?.sampleIndex,
      }
    );
    controllerRef.current = controller;
    setSpeechEngine(controller.engine);
  };

  const handleFinishListening = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (controllerRef.current) {
      stopSpeechSafely(false);
    } else if (rawText.trim()) {
      runAIParsing(rawText, "voice");
    }
  };

  const handleInstantTextSave = () => {
    const trimmed = rawText.trim();
    if (!trimmed) return;
    const firstLine = trimmed.split("\n")[0].trim();
    const quickTitle = firstLine.length > 28 ? `${firstLine.slice(0, 27)}…` : firstLine;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    onSave({
      title: quickTitle,
      body: trimmed,
      source: "text",
      selectedExistingLabelIds: [],
      newLabelsToCreate: [],
    });
  };

  const toggleExistingLabel = (labelId: string) => {
    setSelectedExistingIds((prev) =>
      prev.includes(labelId) ? prev.filter((id) => id !== labelId) : [...prev, labelId]
    );
  };

  const toggleSuggestedNewLabel = (item: { name: string; colorKey: LabelColorKey }) => {
    setSelectedNewLabels((prev) =>
      prev.some((l) => l.name === item.name)
        ? prev.filter((l) => l.name !== item.name)
        : [...prev, item]
    );
  };

  const handleAddCustomNewLabel = () => {
    const trimmed = customNewLabel.trim();
    if (!trimmed) return;
    const matched = existingLabels.find((l) => l.name.toLowerCase() === trimmed.toLowerCase());
    if (matched) {
      if (!selectedExistingIds.includes(matched.id)) {
        setSelectedExistingIds((prev) => [...prev, matched.id]);
      }
    } else if (!selectedNewLabels.some((l) => l.name.toLowerCase() === trimmed.toLowerCase())) {
      setSelectedNewLabels((prev) => [
        ...prev,
        {
          name: trimmed,
          colorKey: pickNextPastelColor(existingLabels.length + prev.length),
        },
      ]);
    }
    setCustomNewLabel("");
  };

  const handleConfirmSave = () => {
    const cleanTitle = title.trim() || body.trim().slice(0, 26) || "無題のアイデア";
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    onSave({
      title: cleanTitle,
      body: body.trim(),
      rawTranscript: source === "voice" ? rawText : undefined,
      source,
      selectedExistingLabelIds: selectedExistingIds,
      newLabelsToCreate: selectedNewLabels,
    });
  };

  const handleClose = () => {
    stopSpeechSafely(true);
    onClose();
  };

  const engineLabel =
    speechEngine === "native"
      ? "Android 実マイク音声認識"
      : speechEngine === "web"
      ? "実マイク音声認識（Web Speech）"
      : speechEngine === "audio-recorder"
      ? "実マイク録音 → Gemini解析"
      : "モック音声デモ";

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={[styles.overlay, { backgroundColor: theme.bgOverlay }]}
      >
        <Pressable style={styles.backdropTap} onPress={handleClose} />

        <View
          style={[
            styles.sheet,
            {
              backgroundColor: theme.bgSurface,
              borderColor: theme.borderSubtle,
            },
          ]}
        >
          {/* ハンドルバー & ヘッダー */}
          <View style={[styles.handle, { backgroundColor: theme.borderStrong }]} />

          <View style={styles.sheetHeader}>
            <View style={styles.headerTitleRow}>
              <Ionicons
                name={
                  phase === "listening"
                    ? "mic"
                    : phase === "review"
                    ? "sparkles"
                    : "create-outline"
                }
                size={20}
                color={
                  phase === "listening" ? theme.accentTeal : theme.accentBlue
                }
              />
              <Text style={[styles.sheetTitle, { color: theme.textPrimary }]}>
                {phase === "listening"
                  ? "音声でアイデアを録音中"
                  : phase === "parsing"
                  ? "AIがアイデアを整理中..."
                  : phase === "review"
                  ? "保存候補を確認（ワンタップ保存）"
                  : "クイックメモ入力"}
              </Text>
            </View>
            <Pressable
              onPress={handleClose}
              style={[styles.closeBtn, { backgroundColor: theme.bgChip }]}
              accessibilityLabel="閉じる"
            >
              <Ionicons name="close" size={18} color={theme.textSecondary} />
            </Pressable>
          </View>

          {/* 1. 音声録音中 UI */}
          {phase === "listening" && (
            <View style={styles.listeningWrap}>
              <View
                style={[
                  styles.enginePill,
                  {
                    backgroundColor: theme.accentTealSoft,
                    borderColor: theme.accentTealBorder,
                  },
                ]}
              >
                <View style={[styles.liveDot, { backgroundColor: theme.accentTeal }]} />
                <Text style={[styles.engineText, { color: theme.accentTeal }]}>
                  {engineLabel}（日本語）
                </Text>
              </View>

              <View style={styles.micStage}>
                <Animated.View
                  style={[
                    styles.pulseRing,
                    {
                      backgroundColor: theme.accentTealSoft,
                      transform: [{ scale: pulseAnim }],
                    },
                  ]}
                />
                <Pressable
                  onPress={handleFinishListening}
                  style={[styles.micBigCircle, { backgroundColor: theme.accentTeal }]}
                  accessibilityLabel="録音を終了してAI整形する"
                >
                  <Ionicons name="mic" size={38} color="#FFFFFF" />
                </Pressable>
              </View>

              <View
                style={[
                  styles.transcriptBox,
                  {
                    backgroundColor: theme.bgInput,
                    borderColor: theme.borderSubtle,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.transcriptText,
                    { color: rawText ? theme.textPrimary : theme.textMuted },
                  ]}
                >
                  {rawText || "そのまま話しかけてください…（フィラーは自動で整えます）"}
                </Text>
              </View>

              {speechEngine === "mock" && (
                <View style={styles.mockSwitchRow}>
                  <Text style={[styles.mockSwitchLabel, { color: theme.textMuted }]}>
                    別の発話サンプルを試す:
                  </Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    {MOCK_VOICE_SAMPLES.map((_, idx) => (
                      <Pressable
                        key={idx}
                        onPress={() =>
                          beginVoiceCapture({ useMockDemo: true, sampleIndex: idx })
                        }
                        style={[
                          styles.sampleChip,
                          {
                            backgroundColor: theme.bgChip,
                            borderColor: theme.borderSubtle,
                          },
                        ]}
                      >
                        <Text style={[styles.sampleChipText, { color: theme.textSecondary }]}>
                          例 {idx + 1}
                        </Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                </View>
              )}

              <View style={styles.actionRow}>
                <Pressable
                  onPress={() => {
                    stopSpeechSafely(true);
                    setSource("text");
                    setPhase("typing");
                  }}
                  style={[
                    styles.secondaryBtn,
                    { borderColor: theme.borderStrong, backgroundColor: theme.bgSurface },
                  ]}
                >
                  <Ionicons name="keypad-outline" size={16} color={theme.textSecondary} />
                  <Text style={[styles.secondaryBtnText, { color: theme.textSecondary }]}>
                    テキスト切替
                  </Text>
                </Pressable>

                <Pressable
                  onPress={handleFinishListening}
                  style={[styles.primaryBtn, { backgroundColor: theme.accentBlue }]}
                >
                  <Ionicons name="sparkles" size={16} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>終了してAI整形</Text>
                </Pressable>
              </View>
            </View>
          )}

          {/* 2. テキスト入力 UI */}
          {phase === "typing" && (
            <View style={styles.typingWrap}>
              {speechError && (
                <View
                  style={[
                    styles.noticeBox,
                    { backgroundColor: theme.warningSoft },
                  ]}
                >
                  <Ionicons name="information-circle" size={16} color={theme.warning} />
                  <Text style={[styles.noticeText, { color: theme.warning }]}>
                    {speechError}
                  </Text>
                </View>
              )}

              <TextInput
                value={rawText}
                onChangeText={setRawText}
                placeholder="例: アプリ開発のアイデア。通勤中に片手で読めるニュース要約アプリがほしい"
                placeholderTextColor={theme.textMuted}
                multiline
                autoFocus
                textAlignVertical="top"
                style={[
                  styles.quickTextArea,
                  {
                    backgroundColor: theme.bgInput,
                    borderColor: theme.borderSubtle,
                    color: theme.textPrimary,
                  },
                ]}
              />

              <View style={styles.typingHintRow}>
                <Pressable
                  onPress={() => beginVoiceCapture()}
                  style={[
                    styles.inlineVoiceBtn,
                    {
                      backgroundColor: theme.accentTealSoft,
                      borderColor: theme.accentTealBorder,
                    },
                  ]}
                >
                  <Ionicons name="mic" size={15} color={theme.accentTeal} />
                  <Text style={[styles.inlineVoiceText, { color: theme.accentTeal }]}>
                    音声に切り替える
                  </Text>
                </Pressable>
                <Text style={[styles.charCount, { color: theme.textMuted }]}>
                  {rawText.trim().length}文字
                </Text>
              </View>

              <View style={styles.actionRow}>
                <Pressable
                  disabled={!rawText.trim()}
                  onPress={handleInstantTextSave}
                  style={[
                    styles.secondaryBtn,
                    {
                      borderColor: theme.borderStrong,
                      opacity: rawText.trim() ? 1 : 0.45,
                    },
                  ]}
                >
                  <Ionicons name="flash-outline" size={16} color={theme.textPrimary} />
                  <Text style={[styles.secondaryBtnText, { color: theme.textPrimary }]}>
                    そのまま即保存
                  </Text>
                </Pressable>

                <Pressable
                  disabled={!rawText.trim()}
                  onPress={() => runAIParsing(rawText, "text")}
                  style={[
                    styles.primaryBtn,
                    {
                      backgroundColor: theme.accentBlue,
                      opacity: rawText.trim() ? 1 : 0.45,
                    },
                  ]}
                >
                  <Ionicons name="sparkles" size={16} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>AI整形＆ラベル提案</Text>
                </Pressable>
              </View>
            </View>
          )}

          {/* 3. AI解析中 UI */}
          {phase === "parsing" && (
            <View style={styles.parsingWrap}>
              <ActivityIndicator size="large" color={theme.accentBlue} />
              <Text style={[styles.parsingTitle, { color: theme.textPrimary }]}>
                タイトル要約とラベルを選定中…
              </Text>
              <Text style={[styles.parsingSub, { color: theme.textMuted }]}>
                既存ラベルを優先しつつ、フィラーを自然に整えています
              </Text>
            </View>
          )}

          {/* 4. 保存候補の確認 & ワンタップ保存 UI */}
          {phase === "review" && candidate && (
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.reviewScroll}
            >
              <View style={styles.aiMetaRow}>
                <View
                  style={[
                    styles.metaPill,
                    {
                      backgroundColor: theme.accentBlueSoft,
                      borderColor: theme.accentBlueBorder,
                    },
                  ]}
                >
                  <Ionicons name="sparkles" size={12} color={theme.accentBlue} />
                  <Text style={[styles.metaPillText, { color: theme.accentBlue }]}>
                    {candidate.parserMode === "mock"
                      ? "モックAI整形"
                      : `AI整形 (${candidate.modelName})`}
                  </Text>
                </View>

                {candidate.removedFillers.length > 0 && (
                  <View
                    style={[
                      styles.metaPill,
                      {
                        backgroundColor: theme.accentTealSoft,
                        borderColor: theme.accentTealBorder,
                      },
                    ]}
                  >
                    <Text style={[styles.metaPillText, { color: theme.accentTeal }]}>
                      フィラー除去: {candidate.removedFillers.join("・")}
                    </Text>
                  </View>
                )}
              </View>

              <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>
                タイトル（要約）
              </Text>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="タイトル"
                placeholderTextColor={theme.textMuted}
                style={[
                  styles.titleInput,
                  {
                    backgroundColor: theme.bgInput,
                    borderColor: theme.borderSubtle,
                    color: theme.textPrimary,
                  },
                ]}
              />

              <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>
                本文（整形済み）
              </Text>
              <TextInput
                value={body}
                onChangeText={setBody}
                placeholder="本文の詳細"
                placeholderTextColor={theme.textMuted}
                multiline
                textAlignVertical="top"
                style={[
                  styles.bodyInput,
                  {
                    backgroundColor: theme.bgInput,
                    borderColor: theme.borderSubtle,
                    color: theme.textPrimary,
                  },
                ]}
              />

              {/* ラベル選択（既存 + AI新規提案） */}
              <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>
                ラベル（タップで切替・NEWは保存時に自動作成）
              </Text>

              <View style={styles.labelsPickerWrap}>
                {existingLabels.map((label) => (
                  <LabelBadge
                    key={label.id}
                    name={label.name}
                    colorKey={label.colorKey}
                    theme={theme}
                    size="md"
                    selected={selectedExistingIds.includes(label.id)}
                    onPress={() => toggleExistingLabel(label.id)}
                  />
                ))}

                {candidate.suggestedLabels
                  .filter((sl) => !sl.isExisting)
                  .map((sl) => {
                    const isSelected = selectedNewLabels.some((n) => n.name === sl.name);
                    return (
                      <LabelBadge
                        key={`new_${sl.name}`}
                        name={sl.name}
                        colorKey={sl.suggestedColorKey}
                        theme={theme}
                        size="md"
                        isNewBadge
                        selected={isSelected}
                        onPress={() =>
                          toggleSuggestedNewLabel({
                            name: sl.name,
                            colorKey: sl.suggestedColorKey,
                          })
                        }
                      />
                    );
                  })}

                {selectedNewLabels
                  .filter(
                    (custom) =>
                      !candidate.suggestedLabels.some(
                        (sl) => !sl.isExisting && sl.name === custom.name
                      )
                  )
                  .map((custom) => (
                    <LabelBadge
                      key={`custom_${custom.name}`}
                      name={custom.name}
                      colorKey={custom.colorKey}
                      theme={theme}
                      size="md"
                      isNewBadge
                      selected
                      onPress={() => toggleSuggestedNewLabel(custom)}
                    />
                  ))}
              </View>

              <View style={styles.addLabelRow}>
                <TextInput
                  value={customNewLabel}
                  onChangeText={setCustomNewLabel}
                  placeholder="新しいラベルを追加..."
                  placeholderTextColor={theme.textMuted}
                  onSubmitEditing={handleAddCustomNewLabel}
                  returnKeyType="done"
                  style={[
                    styles.addLabelInput,
                    {
                      backgroundColor: theme.bgInput,
                      borderColor: theme.borderSubtle,
                      color: theme.textPrimary,
                    },
                  ]}
                />
                <Pressable
                  onPress={handleAddCustomNewLabel}
                  style={[styles.addLabelBtn, { backgroundColor: theme.bgChip }]}
                >
                  <Ionicons name="add" size={20} color={theme.accentBlue} />
                </Pressable>
              </View>

              <View style={styles.actionRow}>
                <Pressable
                  onPress={() => beginVoiceCapture()}
                  style={[styles.secondaryBtn, { borderColor: theme.borderStrong }]}
                >
                  <Ionicons name="refresh" size={16} color={theme.textSecondary} />
                  <Text style={[styles.secondaryBtnText, { color: theme.textSecondary }]}>
                    録り直す
                  </Text>
                </Pressable>

                <Pressable
                  onPress={handleConfirmSave}
                  style={[styles.primaryBtn, { backgroundColor: theme.accentBlue }]}
                >
                  <Ionicons name="checkmark-circle" size={18} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>この内容で保存</Text>
                </Pressable>
              </View>
            </ScrollView>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
  },
  backdropTap: {
    flex: 1,
  },
  sheet: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderTopWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 24,
    maxHeight: "88%",
  },
  handle: {
    width: 40,
    height: 4.5,
    borderRadius: 999,
    alignSelf: "center",
    marginBottom: 14,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  headerTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
  },
  sheetTitle: {
    fontSize: 16.5,
    fontWeight: "700",
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  listeningWrap: {
    alignItems: "center",
    gap: 16,
  },
  enginePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
  },
  engineText: {
    fontSize: 12,
    fontWeight: "700",
  },
  micStage: {
    width: 112,
    height: 112,
    alignItems: "center",
    justifyContent: "center",
  },
  pulseRing: {
    position: "absolute",
    width: 108,
    height: 108,
    borderRadius: 999,
  },
  micBigCircle: {
    width: 78,
    height: 78,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    elevation: 6,
  },
  transcriptBox: {
    width: "100%",
    minHeight: 84,
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  transcriptText: {
    fontSize: 14.5,
    lineHeight: 22,
  },
  mockSwitchRow: {
    width: "100%",
    gap: 6,
  },
  mockSwitchLabel: {
    fontSize: 11.5,
    fontWeight: "600",
  },
  sampleChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    marginRight: 8,
  },
  sampleChipText: {
    fontSize: 12,
    fontWeight: "600",
  },
  typingWrap: {
    gap: 12,
  },
  noticeBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 10,
    borderRadius: 12,
  },
  noticeText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: "600",
  },
  quickTextArea: {
    minHeight: 124,
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    fontSize: 15,
    lineHeight: 22,
  },
  typingHintRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  inlineVoiceBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  inlineVoiceText: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  charCount: {
    fontSize: 12,
  },
  parsingWrap: {
    alignItems: "center",
    paddingVertical: 36,
    gap: 12,
  },
  parsingTitle: {
    fontSize: 16,
    fontWeight: "700",
  },
  parsingSub: {
    fontSize: 13,
    textAlign: "center",
  },
  reviewScroll: {
    gap: 10,
    paddingBottom: 6,
  },
  aiMetaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 4,
  },
  metaPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  metaPillText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  fieldLabel: {
    fontSize: 12.5,
    fontWeight: "700",
    marginTop: 4,
  },
  titleInput: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 15.5,
    fontWeight: "700",
  },
  bodyInput: {
    minHeight: 96,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 14.5,
    lineHeight: 21,
  },
  labelsPickerWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 2,
  },
  addLabelRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 4,
  },
  addLabelInput: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13.5,
  },
  addLabelBtn: {
    width: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  actionRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 10,
    width: "100%",
  },
  secondaryBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 13,
  },
  secondaryBtnText: {
    fontSize: 13.5,
    fontWeight: "700",
  },
  primaryBtn: {
    flex: 1.4,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 14,
    paddingVertical: 13,
  },
  primaryBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
});
