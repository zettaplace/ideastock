/**
 * IdeaStock - Label Manager Bottom Sheet
 * ラベルの作成・名称変更・パステルカラー変更・削除を行える管理UI。
 */

import React, { useState } from "react";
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
import { AppTheme, LABEL_COLOR_PALETTE, pickNextPastelColor } from "../theme/colors";
import { Idea, Label, LabelColorKey } from "../types/idea";
import { LabelBadge } from "./LabelBadge";

interface LabelManagerSheetProps {
  visible: boolean;
  labels: Label[];
  ideas: Idea[];
  theme: AppTheme;
  onClose: () => void;
  onCreateLabel: (name: string, colorKey: LabelColorKey) => void;
  onUpdateLabel: (labelId: string, name: string, colorKey: LabelColorKey) => void;
  onDeleteLabel: (labelId: string) => void;
}

export function LabelManagerSheet({
  visible,
  labels,
  ideas,
  theme,
  onClose,
  onCreateLabel,
  onUpdateLabel,
  onDeleteLabel,
}: LabelManagerSheetProps) {
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState<LabelColorKey>("sky");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [editingColor, setEditingColor] = useState<LabelColorKey>("sky");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [duplicateError, setDuplicateError] = useState<string | null>(null);

  const countIdeasForLabel = (labelId: string) =>
    ideas.filter((idea) => !idea.isArchived && idea.labelIds.includes(labelId)).length;

  const handleCreate = () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    if (labels.some((l) => l.name.toLowerCase() === trimmed.toLowerCase())) {
      setDuplicateError("同じ名前のラベルがすでに存在します。");
      return;
    }
    setDuplicateError(null);
    onCreateLabel(trimmed, newColor);
    setNewName("");
    setNewColor(pickNextPastelColor(labels.length + 1));
  };

  const startEdit = (label: Label) => {
    setDeletingId(null);
    setEditingId(label.id);
    setEditingName(label.name);
    setEditingColor(label.colorKey);
  };

  const commitEdit = () => {
    if (!editingId) return;
    const trimmed = editingName.trim();
    if (!trimmed) return;
    onUpdateLabel(editingId, trimmed, editingColor);
    setEditingId(null);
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
              <Ionicons name="pricetags-outline" size={20} color={theme.accentBlue} />
              <Text style={[styles.headerTitle, { color: theme.textPrimary }]}>
                ラベル管理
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
            {/* 新規ラベル作成 */}
            <View
              style={[
                styles.createCard,
                {
                  backgroundColor: theme.bgInput,
                  borderColor: theme.borderSubtle,
                },
              ]}
            >
              <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>
                新しいラベルを作成
              </Text>
              <View style={styles.createRow}>
                <TextInput
                  value={newName}
                  onChangeText={(v) => {
                    setNewName(v);
                    if (duplicateError) setDuplicateError(null);
                  }}
                  placeholder="例: 副業、旅行、デザイン"
                  placeholderTextColor={theme.textMuted}
                  onSubmitEditing={handleCreate}
                  returnKeyType="done"
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.bgSurface,
                      borderColor: theme.borderSubtle,
                      color: theme.textPrimary,
                    },
                  ]}
                />
                <Pressable
                  disabled={!newName.trim()}
                  onPress={handleCreate}
                  style={[
                    styles.createBtn,
                    {
                      backgroundColor: theme.accentBlue,
                      opacity: newName.trim() ? 1 : 0.45,
                    },
                  ]}
                >
                  <Text style={styles.createBtnText}>追加</Text>
                </Pressable>
              </View>
              {Boolean(duplicateError) && (
                <Text style={[styles.errorHint, { color: theme.danger }]}>
                  {duplicateError}
                </Text>
              )}

              <View style={styles.paletteRow}>
                {LABEL_COLOR_PALETTE.map((spec) => {
                  const selected = newColor === spec.key;
                  return (
                    <Pressable
                      key={spec.key}
                      onPress={() => setNewColor(spec.key)}
                      accessibilityLabel={spec.labelJa}
                      style={[
                        styles.swatch,
                        {
                          backgroundColor: theme.isDark ? spec.dark.bg : spec.light.bg,
                          borderColor: selected ? theme.textPrimary : spec.dot,
                          borderWidth: selected ? 2.2 : 1.2,
                        },
                      ]}
                    >
                      <View style={[styles.swatchDot, { backgroundColor: spec.dot }]} />
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* 既存ラベル一覧 */}
            <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>
              登録済みラベル（{labels.length}）
            </Text>

            {labels.map((label) => {
              const isEditing = editingId === label.id;
              return (
                <View
                  key={label.id}
                  style={[
                    styles.labelRowCard,
                    {
                      backgroundColor: theme.bgSurface,
                      borderColor: theme.borderSubtle,
                    },
                  ]}
                >
                  {isEditing ? (
                    <View style={styles.editBlock}>
                      <View style={styles.createRow}>
                        <TextInput
                          value={editingName}
                          onChangeText={setEditingName}
                          autoFocus
                          style={[
                            styles.input,
                            {
                              backgroundColor: theme.bgInput,
                              borderColor: theme.borderSubtle,
                              color: theme.textPrimary,
                            },
                          ]}
                        />
                        <Pressable
                          onPress={commitEdit}
                          style={[styles.createBtn, { backgroundColor: theme.accentTeal }]}
                        >
                          <Text style={styles.createBtnText}>保存</Text>
                        </Pressable>
                      </View>
                      <View style={styles.paletteRow}>
                        {LABEL_COLOR_PALETTE.map((spec) => {
                          const selected = editingColor === spec.key;
                          return (
                            <Pressable
                              key={spec.key}
                              onPress={() => setEditingColor(spec.key)}
                              style={[
                                styles.swatch,
                                {
                                  backgroundColor: theme.isDark
                                    ? spec.dark.bg
                                    : spec.light.bg,
                                  borderColor: selected ? theme.textPrimary : spec.dot,
                                  borderWidth: selected ? 2.2 : 1.2,
                                },
                              ]}
                            >
                              <View
                                style={[styles.swatchDot, { backgroundColor: spec.dot }]}
                              />
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  ) : deletingId === label.id ? (
                    <View style={styles.deleteConfirmRow}>
                      <Text style={[styles.deleteConfirmMsg, { color: theme.danger }]}>
                        「{label.name}」を削除しますか？（アイデア本体は残ります）
                      </Text>
                      <View style={styles.rowActions}>
                        <Pressable
                          onPress={() => setDeletingId(null)}
                          style={[styles.confirmChipBtn, { backgroundColor: theme.bgChip }]}
                        >
                          <Text
                            style={[styles.confirmChipText, { color: theme.textSecondary }]}
                          >
                            やめる
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={() => {
                            onDeleteLabel(label.id);
                            setDeletingId(null);
                          }}
                          style={[styles.confirmChipBtn, { backgroundColor: theme.danger }]}
                        >
                          <Text style={[styles.confirmChipText, { color: "#FFFFFF" }]}>
                            削除
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  ) : (
                    <View style={styles.rowMain}>
                      <LabelBadge
                        name={label.name}
                        colorKey={label.colorKey}
                        theme={theme}
                        size="md"
                        count={countIdeasForLabel(label.id)}
                      />
                      <View style={styles.rowActions}>
                        <Pressable
                          onPress={() => startEdit(label)}
                          style={[styles.iconActionBtn, { backgroundColor: theme.bgChip }]}
                          accessibilityLabel={`${label.name}を編集`}
                        >
                          <Ionicons
                            name="pencil-outline"
                            size={16}
                            color={theme.textSecondary}
                          />
                        </Pressable>
                        <Pressable
                          onPress={() => {
                            setEditingId(null);
                            setDeletingId(label.id);
                          }}
                          style={[styles.iconActionBtn, { backgroundColor: theme.dangerSoft }]}
                          accessibilityLabel={`${label.name}を削除`}
                        >
                          <Ionicons name="trash-outline" size={16} color={theme.danger} />
                        </Pressable>
                      </View>
                    </View>
                  )}
                </View>
              );
            })}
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
    maxHeight: "86%",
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
    gap: 8,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "700",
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
    paddingBottom: 12,
  },
  createCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 10,
    marginBottom: 6,
  },
  sectionLabel: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  createRow: {
    flexDirection: "row",
    gap: 8,
  },
  input: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  createBtn: {
    borderRadius: 12,
    paddingHorizontal: 16,
    justifyContent: "center",
    alignItems: "center",
  },
  createBtnText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 13.5,
  },
  paletteRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  swatch: {
    width: 28,
    height: 28,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  swatchDot: {
    width: 11,
    height: 11,
    borderRadius: 999,
  },
  labelRowCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
  },
  rowMain: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  rowActions: {
    flexDirection: "row",
    gap: 8,
  },
  iconActionBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  editBlock: {
    gap: 10,
  },
  errorHint: {
    fontSize: 12,
    fontWeight: "600",
  },
  deleteConfirmRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  deleteConfirmMsg: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: "700",
  },
  confirmChipBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 9,
  },
  confirmChipText: {
    fontSize: 12,
    fontWeight: "700",
  },
});
