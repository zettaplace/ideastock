/**
 * IdeaStock - Idea Detail & Edit Bottom Sheet
 * タイトル・本文の編集、ラベル追加/削除、AI再整形、アーカイブ、完全削除に対応。
 */

import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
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
import { AppTheme, pickNextPastelColor } from "../theme/colors";
import { Idea, Label, LabelColorKey } from "../types/idea";
import { parseIdeaInput } from "../services/aiParserService";
import { formatIdeaTimestamp } from "../utils/idAndDate";
import { LabelBadge } from "./LabelBadge";

interface IdeaDetailSheetProps {
  idea: Idea | null;
  labels: Label[];
  forceMockAI: boolean;
  runtimeApiKey: string;
  runtimeModel: string;
  theme: AppTheme;
  onClose: () => void;
  onUpdate: (
    ideaId: string,
    updates: {
      title: string;
      body: string;
      labelIds: string[];
      newLabelsToCreate?: Array<{ name: string; colorKey: LabelColorKey }>;
    }
  ) => void;
  onToggleArchive: (ideaId: string) => void;
  onDelete: (ideaId: string) => void;
}

export function IdeaDetailSheet({
  idea,
  labels,
  forceMockAI,
  runtimeApiKey,
  runtimeModel,
  theme,
  onClose,
  onUpdate,
  onToggleArchive,
  onDelete,
}: IdeaDetailSheetProps) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [selectedLabelIds, setSelectedLabelIds] = useState<string[]>([]);
  const [pendingNewLabels, setPendingNewLabels] = useState<
    Array<{ name: string; colorKey: LabelColorKey }>
  >([]);
  const [newLabelName, setNewLabelName] = useState("");
  const [isReparsing, setIsReparsing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    if (!idea) return;
    setTitle(idea.title);
    setBody(idea.body);
    setSelectedLabelIds(idea.labelIds);
    setPendingNewLabels([]);
    setNewLabelName("");
    setIsReparsing(false);
    setConfirmingDelete(false);
  }, [idea]);

  if (!idea) {
    return null;
  }

  const toggleLabel = (labelId: string) => {
    setSelectedLabelIds((prev) =>
      prev.includes(labelId) ? prev.filter((id) => id !== labelId) : [...prev, labelId]
    );
  };

  const handleAddInlineLabel = () => {
    const trimmed = newLabelName.trim();
    if (!trimmed) return;
    const existing = labels.find((l) => l.name.toLowerCase() === trimmed.toLowerCase());
    if (existing) {
      if (!selectedLabelIds.includes(existing.id)) {
        setSelectedLabelIds((prev) => [...prev, existing.id]);
      }
    } else if (!pendingNewLabels.some((l) => l.name.toLowerCase() === trimmed.toLowerCase())) {
      setPendingNewLabels((prev) => [
        ...prev,
        {
          name: trimmed,
          colorKey: pickNextPastelColor(labels.length + prev.length),
        },
      ]);
    }
    setNewLabelName("");
  };

  const handleAIReparse = async () => {
    const combined = `${title}\n${body}`.trim();
    if (!combined) return;
    setIsReparsing(true);
    try {
      const parsed = await parseIdeaInput(combined, labels, idea.source, {
        forceMock: forceMockAI,
        runtimeApiKey,
        runtimeModel,
      });
      setTitle(parsed.title);
      setBody(parsed.body);
      const nextExisting = new Set(selectedLabelIds);
      const nextNew = [...pendingNewLabels];
      parsed.suggestedLabels.forEach((sl) => {
        if (sl.isExisting && sl.matchedLabelId) {
          nextExisting.add(sl.matchedLabelId);
        } else if (!nextNew.some((n) => n.name === sl.name)) {
          nextNew.push({ name: sl.name, colorKey: sl.suggestedColorKey });
        }
      });
      setSelectedLabelIds(Array.from(nextExisting));
      setPendingNewLabels(nextNew);
    } finally {
      setIsReparsing(false);
    }
  };

  const handleSave = () => {
    onUpdate(idea.id, {
      title: title.trim() || "無題のアイデア",
      body: body.trim(),
      labelIds: selectedLabelIds,
      newLabelsToCreate: pendingNewLabels,
    });
    onClose();
  };

  const handleExecuteDelete = () => {
    onDelete(idea.id);
    onClose();
  };

  return (
    <Modal visible={Boolean(idea)} transparent animationType="slide" onRequestClose={onClose}>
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
            <View>
              <Text style={[styles.headerTitle, { color: theme.textPrimary }]}>
                アイデア詳細・編集
              </Text>
              <Text style={[styles.headerSub, { color: theme.textMuted }]}>
                作成: {formatIdeaTimestamp(idea.createdAt)} ·{" "}
                {idea.source === "voice" ? "音声入力" : "テキスト入力"}
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              style={[styles.closeBtn, { backgroundColor: theme.bgChip }]}
            >
              <Ionicons name="close" size={18} color={theme.textSecondary} />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.scrollBody}
          >
            <View style={styles.labelRowHeader}>
              <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>
                タイトル
              </Text>
              <Pressable
                onPress={handleAIReparse}
                disabled={isReparsing}
                style={[
                  styles.aiReparseBtn,
                  {
                    backgroundColor: theme.accentTealSoft,
                    borderColor: theme.accentTealBorder,
                  },
                ]}
              >
                {isReparsing ? (
                  <ActivityIndicator size="small" color={theme.accentTeal} />
                ) : (
                  <Ionicons name="sparkles" size={13} color={theme.accentTeal} />
                )}
                <Text style={[styles.aiReparseText, { color: theme.accentTeal }]}>
                  AIで再整形
                </Text>
              </Pressable>
            </View>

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

            <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>本文</Text>
            <TextInput
              value={body}
              onChangeText={setBody}
              placeholder="詳細メモ"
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

            {Boolean(idea.rawTranscript) && (
              <View
                style={[
                  styles.rawTranscriptCard,
                  {
                    backgroundColor: theme.bgChip,
                    borderColor: theme.borderSubtle,
                  },
                ]}
              >
                <Text style={[styles.rawTranscriptLabel, { color: theme.textMuted }]}>
                  元の音声文字起こし
                </Text>
                <Text style={[styles.rawTranscriptText, { color: theme.textSecondary }]}>
                  {idea.rawTranscript}
                </Text>
              </View>
            )}

            <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>
              ラベル（タップで追加・解除）
            </Text>
            <View style={styles.labelsWrap}>
              {labels.map((label) => (
                <LabelBadge
                  key={label.id}
                  name={label.name}
                  colorKey={label.colorKey}
                  theme={theme}
                  size="md"
                  selected={selectedLabelIds.includes(label.id)}
                  onPress={() => toggleLabel(label.id)}
                />
              ))}
              {pendingNewLabels.map((nl) => (
                <LabelBadge
                  key={`pending_${nl.name}`}
                  name={nl.name}
                  colorKey={nl.colorKey}
                  theme={theme}
                  size="md"
                  isNewBadge
                  selected
                  onPress={() =>
                    setPendingNewLabels((prev) => prev.filter((item) => item.name !== nl.name))
                  }
                />
              ))}
            </View>

            <View style={styles.inlineAddRow}>
              <TextInput
                value={newLabelName}
                onChangeText={setNewLabelName}
                placeholder="新しいラベル名を入力..."
                placeholderTextColor={theme.textMuted}
                onSubmitEditing={handleAddInlineLabel}
                returnKeyType="done"
                style={[
                  styles.inlineAddInput,
                  {
                    backgroundColor: theme.bgInput,
                    borderColor: theme.borderSubtle,
                    color: theme.textPrimary,
                  },
                ]}
              />
              <Pressable
                onPress={handleAddInlineLabel}
                style={[styles.inlineAddBtn, { backgroundColor: theme.bgChip }]}
              >
                <Ionicons name="add" size={20} color={theme.accentBlue} />
              </Pressable>
            </View>

            {/* 保存ボタン */}
            <Pressable
              onPress={handleSave}
              style={[styles.saveBtn, { backgroundColor: theme.accentBlue }]}
            >
              <Ionicons name="checkmark" size={18} color="#FFFFFF" />
              <Text style={styles.saveBtnText}>変更を保存する</Text>
            </Pressable>

            {/* アーカイブ・完全削除 */}
            {confirmingDelete ? (
              <View
                style={[
                  styles.deleteConfirmBox,
                  {
                    backgroundColor: theme.dangerSoft,
                    borderColor: theme.danger,
                  },
                ]}
              >
                <Text style={[styles.deleteConfirmText, { color: theme.danger }]}>
                  このアイデアを完全削除しますか？（取り消せません）
                </Text>
                <View style={styles.dangerActionsRow}>
                  <Pressable
                    onPress={() => setConfirmingDelete(false)}
                    style={[
                      styles.outlineActionBtn,
                      {
                        borderColor: theme.borderStrong,
                        backgroundColor: theme.bgSurface,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.outlineActionText,
                        { color: theme.textSecondary },
                      ]}
                    >
                      キャンセル
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={handleExecuteDelete}
                    style={[
                      styles.outlineActionBtn,
                      {
                        borderColor: theme.danger,
                        backgroundColor: theme.danger,
                      },
                    ]}
                  >
                    <Ionicons name="trash" size={16} color="#FFFFFF" />
                    <Text style={[styles.outlineActionText, { color: "#FFFFFF" }]}>
                      削除を実行
                    </Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <View style={styles.dangerActionsRow}>
                <Pressable
                  onPress={() => {
                    onToggleArchive(idea.id);
                    onClose();
                  }}
                  style={[
                    styles.outlineActionBtn,
                    { borderColor: theme.borderStrong, backgroundColor: theme.bgSurface },
                  ]}
                >
                  <Ionicons
                    name={idea.isArchived ? "arrow-undo-outline" : "archive-outline"}
                    size={16}
                    color={theme.textSecondary}
                  />
                  <Text style={[styles.outlineActionText, { color: theme.textSecondary }]}>
                    {idea.isArchived ? "アーカイブ解除" : "アーカイブ"}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => setConfirmingDelete(true)}
                  style={[
                    styles.outlineActionBtn,
                    {
                      borderColor: theme.dangerSoft,
                      backgroundColor: theme.dangerSoft,
                    },
                  ]}
                >
                  <Ionicons name="trash-outline" size={16} color={theme.danger} />
                  <Text style={[styles.outlineActionText, { color: theme.danger }]}>
                    完全削除
                  </Text>
                </Pressable>
              </View>
            )}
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
    maxHeight: "90%",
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
  headerTitle: {
    fontSize: 17,
    fontWeight: "700",
  },
  headerSub: {
    fontSize: 12,
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  scrollBody: {
    gap: 10,
    paddingBottom: 10,
  },
  labelRowHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  fieldLabel: {
    fontSize: 12.5,
    fontWeight: "700",
    marginTop: 4,
  },
  aiReparseBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  aiReparseText: {
    fontSize: 12,
    fontWeight: "700",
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
    minHeight: 110,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 14.5,
    lineHeight: 22,
  },
  rawTranscriptCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 11,
    gap: 4,
  },
  rawTranscriptLabel: {
    fontSize: 11,
    fontWeight: "700",
  },
  rawTranscriptText: {
    fontSize: 12.5,
    lineHeight: 18.5,
  },
  labelsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  inlineAddRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 2,
  },
  inlineAddInput: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13.5,
  },
  inlineAddBtn: {
    width: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  saveBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 14,
    paddingVertical: 14,
    marginTop: 8,
  },
  saveBtnText: {
    color: "#FFFFFF",
    fontSize: 14.5,
    fontWeight: "700",
  },
  dangerActionsRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 4,
  },
  deleteConfirmBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 8,
    marginTop: 4,
  },
  deleteConfirmText: {
    fontSize: 13,
    fontWeight: "700",
    textAlign: "center",
  },
  outlineActionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 13,
    paddingVertical: 11,
  },
  outlineActionText: {
    fontSize: 13,
    fontWeight: "700",
  },
});
