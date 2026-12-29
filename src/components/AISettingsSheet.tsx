/**
 * IdeaStock - AI & Voice Settings Bottom Sheet
 * 実運用向けに Gemini API キー（端末ローカルのみ保存）とモデル、音声認識エンジンの状態を管理します。
 */

import React, { useEffect, useState } from "react";
import {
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
import { Ionicons } from "@expo/vector-icons";
import { AppTheme } from "../theme/colors";
import {
  AVAILABLE_GEMINI_MODELS,
  DEFAULT_GEMINI_MODEL,
  getAIConfigStatus,
  saveLocalAICredentials,
} from "../services/aiParserService";
import { detectAvailableSpeechEngine } from "../services/speechService";

interface AISettingsSheetProps {
  visible: boolean;
  apiKey: string;
  model: string;
  forceMockAI: boolean;
  theme: AppTheme;
  onClose: () => void;
  onSavedCredentials: (apiKey: string, model: string) => void;
  onToggleForceMock: (next: boolean) => void;
}

export function AISettingsSheet({
  visible,
  apiKey,
  model,
  forceMockAI,
  theme,
  onClose,
  onSavedCredentials,
  onToggleForceMock,
}: AISettingsSheetProps) {
  const [keyInput, setKeyInput] = useState("");
  const [selectedModel, setSelectedModel] = useState(DEFAULT_GEMINI_MODEL);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setKeyInput(apiKey);
    setSelectedModel(model || DEFAULT_GEMINI_MODEL);
    setSavedNotice(null);
  }, [visible, apiKey, model]);

  const speechEngine = detectAvailableSpeechEngine();
  const aiStatus = getAIConfigStatus(forceMockAI, keyInput, selectedModel);

  const speechStatusText =
    speechEngine === "native"
      ? "Android / iOS ネイティブ音声認識（実マイク利用可）"
      : speechEngine === "web"
      ? "ブラウザ音声認識 Web Speech API（実マイク利用可）"
      : speechEngine === "audio-recorder"
      ? "マイク録音 → Gemini 音声解析（実マイク利用可）"
      : "この環境ではマイク非対応のためデモ音声で動作します";

  const handleSave = async () => {
    const saved = await saveLocalAICredentials(keyInput, selectedModel);
    if (saved.apiKey && forceMockAI) {
      onToggleForceMock(false);
    }
    onSavedCredentials(saved.apiKey, saved.model);
    setSavedNotice(
      saved.apiKey
        ? "Gemini API キーをこの端末に保存しました（実AI整形が有効です）。"
        : "APIキーをクリアしました（ローカル整形モードで動作します）。"
    );
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={[styles.overlay, { backgroundColor: theme.bgOverlay }]}
      >
        <Pressable style={styles.backdropTap} onPress={onClose} />

        <View
          style={[
            styles.sheet,
            { backgroundColor: theme.bgSurface, borderColor: theme.borderSubtle },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: theme.borderStrong }]} />

          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <Ionicons name="sparkles" size={20} color={theme.accentBlue} />
              <View>
                <Text style={[styles.headerTitle, { color: theme.textPrimary }]}>
                  AI・音声入力設定
                </Text>
                <Text style={[styles.headerSub, { color: theme.textMuted }]}>
                  実マイク音声認識 ＋ Gemini AI による自動整理
                </Text>
              </View>
            </View>
            <Pressable
              onPress={onClose}
              style={[styles.closeBtn, { backgroundColor: theme.bgChip }]}
              accessibilityLabel="閉じる"
            >
              <Ionicons name="close" size={18} color={theme.textSecondary} />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.scrollBody}
          >
            {/* 音声入力ステータス */}
            <View
              style={[
                styles.statusCard,
                {
                  backgroundColor: theme.accentTealSoft,
                  borderColor: theme.accentTealBorder,
                },
              ]}
            >
              <View style={styles.statusRow}>
                <Ionicons name="mic" size={16} color={theme.accentTeal} />
                <Text style={[styles.statusTitle, { color: theme.accentTeal }]}>
                  音声入力エンジン
                </Text>
              </View>
              <Text style={[styles.statusDesc, { color: theme.textPrimary }]}>
                {speechStatusText}
              </Text>
              <Text style={[styles.statusHint, { color: theme.textSecondary }]}>
                ※「声でメモ」ボタンは常にこの端末のマイクで録音・文字起こしを行います（APIキー未設定でも実音声入力できます）。
              </Text>
            </View>

            {Boolean(savedNotice) && (
              <View style={[styles.noticeBanner, { backgroundColor: theme.accentBlueSoft }]}>
                <Ionicons name="checkmark-circle" size={16} color={theme.accentBlue} />
                <Text style={[styles.noticeText, { color: theme.accentBlue }]}>
                  {savedNotice}
                </Text>
              </View>
            )}

            {/* Gemini API キー設定 */}
            <View
              style={[
                styles.sectionCard,
                {
                  backgroundColor: theme.bgInput,
                  borderColor: theme.borderSubtle,
                },
              ]}
            >
              <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>
                Gemini AI 整形設定（現在:{" "}
                {aiStatus.mode === "mock" ? "ローカル整形" : `Gemini (${aiStatus.model})`}）
              </Text>
              <Text style={[styles.helperText, { color: theme.textMuted }]}>
                Google AI Studio で取得した Gemini API キーを入力すると、音声の文字起こし結果を本物の AI で高精度に要約・フィラー除去・ラベル提案します。キーはこの端末内のみに保存され、GitHub やクラウドには送信されません。
              </Text>

              <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>
                Gemini API キー
              </Text>
              <TextInput
                value={keyInput}
                onChangeText={setKeyInput}
                placeholder="AIza..."
                placeholderTextColor={theme.textMuted}
                autoCapitalize="none"
                secureTextEntry
                style={[
                  styles.input,
                  {
                    backgroundColor: theme.bgSurface,
                    borderColor: theme.borderSubtle,
                    color: theme.textPrimary,
                  },
                ]}
              />

              <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>
                使用モデル
              </Text>
              <View style={styles.modelList}>
                {AVAILABLE_GEMINI_MODELS.map((m) => {
                  const selected = selectedModel === m.id;
                  return (
                    <Pressable
                      key={m.id}
                      onPress={() => setSelectedModel(m.id)}
                      style={[
                        styles.modelOption,
                        {
                          backgroundColor: selected
                            ? theme.accentBlueSoft
                            : theme.bgSurface,
                          borderColor: selected
                            ? theme.accentBlueBorder
                            : theme.borderSubtle,
                        },
                      ]}
                    >
                      <Ionicons
                        name={selected ? "radio-button-on" : "radio-button-off"}
                        size={17}
                        color={selected ? theme.accentBlue : theme.textMuted}
                      />
                      <Text
                        style={[
                          styles.modelText,
                          { color: selected ? theme.accentBlue : theme.textPrimary },
                        ]}
                      >
                        {m.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.actionRow}>
                <Pressable
                  onPress={async () => {
                    setKeyInput("");
                    await saveLocalAICredentials("", selectedModel);
                    onSavedCredentials("", selectedModel);
                    setSavedNotice("APIキーをクリアしました。");
                  }}
                  style={[
                    styles.secondaryBtn,
                    { borderColor: theme.borderStrong, backgroundColor: theme.bgSurface },
                  ]}
                >
                  <Text style={[styles.secondaryBtnText, { color: theme.textSecondary }]}>
                    キーをクリア
                  </Text>
                </Pressable>

                <Pressable
                  onPress={handleSave}
                  style={[styles.primaryBtn, { backgroundColor: theme.accentBlue }]}
                >
                  <Ionicons name="checkmark" size={17} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>設定を保存</Text>
                </Pressable>
              </View>
            </View>

            {/* ローカル整形モード切替 */}
            <Pressable
              onPress={() => onToggleForceMock(!forceMockAI)}
              style={[
                styles.toggleRow,
                {
                  backgroundColor: theme.bgInput,
                  borderColor: theme.borderSubtle,
                },
              ]}
            >
              <View style={styles.toggleTextWrap}>
                <Text style={[styles.toggleTitle, { color: theme.textPrimary }]}>
                  APIを使わずローカル整形のみで動かす
                </Text>
                <Text style={[styles.toggleSub, { color: theme.textMuted }]}>
                  オフライン時や通信量を節約したいときにONにします（実マイク入力はそのまま使えます）
                </Text>
              </View>
              <Ionicons
                name={forceMockAI ? "checkbox" : "square-outline"}
                size={22}
                color={forceMockAI ? theme.accentBlue : theme.textMuted}
              />
            </Pressable>
          </ScrollView>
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
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  headerTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  headerTitle: {
    fontSize: 16.5,
    fontWeight: "700",
  },
  headerSub: {
    fontSize: 11.5,
    marginTop: 1,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  scrollBody: {
    gap: 12,
    paddingBottom: 10,
  },
  statusCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 13,
    gap: 5,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  statusTitle: {
    fontSize: 12.5,
    fontWeight: "800",
  },
  statusDesc: {
    fontSize: 13.5,
    fontWeight: "700",
  },
  statusHint: {
    fontSize: 11.5,
    lineHeight: 17,
  },
  noticeBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 11,
    borderRadius: 12,
  },
  noticeText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: "600",
  },
  sectionCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  sectionTitle: {
    fontSize: 13.5,
    fontWeight: "700",
  },
  helperText: {
    fontSize: 12,
    lineHeight: 17.5,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: "700",
    marginTop: 2,
  },
  input: {
    borderRadius: 11,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  modelList: {
    gap: 6,
  },
  modelOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 11,
    paddingVertical: 10,
    borderRadius: 11,
    borderWidth: 1,
  },
  modelText: {
    fontSize: 13,
    fontWeight: "600",
    flex: 1,
  },
  actionRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 6,
  },
  primaryBtn: {
    flex: 1.4,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 12,
    paddingVertical: 12,
  },
  primaryBtnText: {
    color: "#FFFFFF",
    fontSize: 13.5,
    fontWeight: "700",
  },
  secondaryBtn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 12,
  },
  secondaryBtnText: {
    fontSize: 13,
    fontWeight: "700",
  },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    padding: 13,
    borderRadius: 14,
    borderWidth: 1,
  },
  toggleTextWrap: {
    flex: 1,
    gap: 2,
  },
  toggleTitle: {
    fontSize: 13,
    fontWeight: "700",
  },
  toggleSub: {
    fontSize: 11.5,
    lineHeight: 16.5,
  },
});
