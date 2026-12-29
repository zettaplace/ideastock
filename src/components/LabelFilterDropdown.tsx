/**
 * IdeaStock - Compact Multi-Select Label Filter Dropdown
 * ラベルが増えても省スペースに収まり、2つ以上のラベルを同時に選択して絞り込めるプルダウン。
 */

import React, { useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { AppTheme, getLabelColorStyle } from "../theme/colors";
import { Label } from "../types/idea";

export type LabelMatchMode = "or" | "and";

interface LabelFilterDropdownProps {
  labels: Label[];
  selectedLabelIds: string[];
  showArchived: boolean;
  matchMode: LabelMatchMode;
  activeIdeaCount: number;
  archivedIdeaCount: number;
  matchedIdeaCount: number;
  labelCounts: Map<string, number>;
  theme: AppTheme;
  onToggleLabel: (labelId: string) => void;
  onSelectAll: () => void;
  onSelectArchived: () => void;
  onChangeMatchMode: (mode: LabelMatchMode) => void;
  onOpenLabelManager: () => void;
}

export function LabelFilterDropdown({
  labels,
  selectedLabelIds,
  showArchived,
  matchMode,
  activeIdeaCount,
  archivedIdeaCount,
  matchedIdeaCount,
  labelCounts,
  theme,
  onToggleLabel,
  onSelectAll,
  onSelectArchived,
  onChangeMatchMode,
  onOpenLabelManager,
}: LabelFilterDropdownProps) {
  const [open, setOpen] = useState(false);
  const [labelQuery, setLabelQuery] = useState("");

  const selectedLabels = useMemo(
    () =>
      selectedLabelIds
        .map((id) => labels.find((l) => l.id === id))
        .filter((l): l is Label => Boolean(l)),
    [labels, selectedLabelIds]
  );

  const singleSelectedPalette =
    !showArchived && selectedLabels.length === 1
      ? getLabelColorStyle(selectedLabels[0].colorKey, theme.isDark)
      : null;

  const filteredLabels = useMemo(() => {
    const q = labelQuery.trim().toLowerCase();
    if (!q) return labels;
    return labels.filter((l) => l.name.toLowerCase().includes(q));
  }, [labels, labelQuery]);

  const isFiltered = showArchived || selectedLabels.length > 0;

  const triggerTitle = showArchived
    ? "アーカイブ"
    : selectedLabels.length === 0
    ? "すべてのラベル"
    : selectedLabels.length === 1
    ? selectedLabels[0].name
    : `${selectedLabels[0].name} 他${selectedLabels.length - 1}件`;

  const triggerCount = showArchived
    ? archivedIdeaCount
    : selectedLabels.length === 0
    ? activeIdeaCount
    : matchedIdeaCount;

  const closeModal = () => {
    setOpen(false);
    setLabelQuery("");
  };

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.trigger,
          {
            backgroundColor: singleSelectedPalette
              ? singleSelectedPalette.bg
              : selectedLabels.length >= 2 && !showArchived
              ? theme.accentBlueSoft
              : theme.bgSurface,
            borderColor: singleSelectedPalette
              ? singleSelectedPalette.border
              : selectedLabels.length >= 2 && !showArchived
              ? theme.accentBlueBorder
              : theme.borderSubtle,
            opacity: pressed ? 0.85 : 1,
          },
        ]}
        accessibilityRole="button"
        accessibilityLabel="ラベルで絞り込む（複数選択可）"
      >
        <View style={styles.triggerLeft}>
          {showArchived ? (
            <Ionicons
              name="archive-outline"
              size={15}
              color={theme.textSecondary}
            />
          ) : selectedLabels.length > 0 ? (
            <View style={styles.multiDotsRow}>
              {selectedLabels.slice(0, 3).map((lbl) => {
                const pal = getLabelColorStyle(lbl.colorKey, theme.isDark);
                return (
                  <View
                    key={lbl.id}
                    style={[styles.dot, { backgroundColor: pal.dot }]}
                  />
                );
              })}
            </View>
          ) : (
            <Ionicons
              name="pricetag-outline"
              size={15}
              color={theme.accentBlue}
            />
          )}

          <Text
            numberOfLines={1}
            style={[
              styles.triggerText,
              {
                color: singleSelectedPalette
                  ? singleSelectedPalette.text
                  : selectedLabels.length >= 2 && !showArchived
                  ? theme.accentBlue
                  : theme.textPrimary,
              },
            ]}
          >
            {triggerTitle}
          </Text>

          <View
            style={[
              styles.countPill,
              {
                backgroundColor: singleSelectedPalette
                  ? theme.isDark
                    ? "rgba(255,255,255,0.12)"
                    : "rgba(255,255,255,0.75)"
                  : theme.bgChip,
              },
            ]}
          >
            <Text
              style={[
                styles.countPillText,
                {
                  color: singleSelectedPalette
                    ? singleSelectedPalette.text
                    : selectedLabels.length >= 2 && !showArchived
                    ? theme.accentBlue
                    : theme.textSecondary,
                },
              ]}
            >
              {triggerCount}
            </Text>
          </View>
        </View>

        <View style={styles.triggerRight}>
          {isFiltered && (
            <Pressable
              onPress={(e) => {
                e.stopPropagation?.();
                onSelectAll();
              }}
              hitSlop={8}
              style={styles.resetBtn}
              accessibilityLabel="絞り込みを解除"
            >
              <Ionicons
                name="close-circle"
                size={16}
                color={
                  singleSelectedPalette
                    ? singleSelectedPalette.text
                    : theme.textMuted
                }
              />
            </Pressable>
          )}
          <Ionicons
            name="chevron-down"
            size={16}
            color={
              singleSelectedPalette
                ? singleSelectedPalette.text
                : theme.textMuted
            }
          />
        </View>
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={closeModal}
      >
        <Pressable
          style={[styles.modalOverlay, { backgroundColor: theme.bgOverlay }]}
          onPress={closeModal}
        >
          <Pressable
            style={[
              styles.dropdownCard,
              {
                backgroundColor: theme.bgSurface,
                borderColor: theme.borderSubtle,
              },
            ]}
            onPress={(e) => e.stopPropagation?.()}
          >
            <View style={styles.dropdownHeader}>
              <View>
                <Text style={[styles.dropdownTitle, { color: theme.textPrimary }]}>
                  ラベルで絞り込み
                </Text>
                <Text style={[styles.dropdownSubtitle, { color: theme.textMuted }]}>
                  複数選択できます（タップでON / OFF）
                </Text>
              </View>
              <Pressable
                onPress={closeModal}
                style={[styles.closeBtn, { backgroundColor: theme.bgChip }]}
                accessibilityLabel="閉じる"
              >
                <Ionicons name="close" size={16} color={theme.textSecondary} />
              </Pressable>
            </View>

            {/* 2つ以上選択時に OR / AND 切替を表示 */}
            {!showArchived && selectedLabels.length >= 2 && (
              <View style={styles.matchModeRow}>
                <Text style={[styles.matchModeLabel, { color: theme.textMuted }]}>
                  絞り込み条件:
                </Text>
                <View
                  style={[
                    styles.matchModeSegment,
                    {
                      backgroundColor: theme.bgInput,
                      borderColor: theme.borderSubtle,
                    },
                  ]}
                >
                  <Pressable
                    onPress={() => onChangeMatchMode("or")}
                    style={[
                      styles.matchModeBtn,
                      matchMode === "or" && {
                        backgroundColor: theme.accentBlue,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.matchModeBtnText,
                        {
                          color:
                            matchMode === "or" ? "#FFFFFF" : theme.textSecondary,
                        },
                      ]}
                    >
                      いずれか (OR)
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => onChangeMatchMode("and")}
                    style={[
                      styles.matchModeBtn,
                      matchMode === "and" && {
                        backgroundColor: theme.accentBlue,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.matchModeBtnText,
                        {
                          color:
                            matchMode === "and" ? "#FFFFFF" : theme.textSecondary,
                        },
                      ]}
                    >
                      すべて含む (AND)
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}

            {/* ラベルが多いときにすぐ探せるインライン検索 */}
            {labels.length >= 5 && (
              <View
                style={[
                  styles.searchRow,
                  {
                    backgroundColor: theme.bgInput,
                    borderColor: theme.borderSubtle,
                  },
                ]}
              >
                <Ionicons name="search" size={15} color={theme.textMuted} />
                <TextInput
                  value={labelQuery}
                  onChangeText={setLabelQuery}
                  placeholder="ラベルを検索..."
                  placeholderTextColor={theme.textMuted}
                  style={[styles.searchInput, { color: theme.textPrimary }]}
                />
                {Boolean(labelQuery) && (
                  <Pressable onPress={() => setLabelQuery("")}>
                    <Ionicons
                      name="close-circle"
                      size={15}
                      color={theme.textMuted}
                    />
                  </Pressable>
                )}
              </View>
            )}

            <ScrollView
              style={styles.optionsList}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* すべて */}
              {!labelQuery.trim() && (
                <Pressable
                  onPress={() => {
                    onSelectAll();
                    closeModal();
                  }}
                  style={({ pressed }) => [
                    styles.optionRow,
                    {
                      backgroundColor:
                        !isFiltered
                          ? theme.accentBlueSoft
                          : pressed
                          ? theme.bgInput
                          : "transparent",
                    },
                  ]}
                >
                  <View style={styles.optionLeft}>
                    <Ionicons
                      name="layers-outline"
                      size={16}
                      color={theme.accentBlue}
                    />
                    <Text
                      style={[
                        styles.optionText,
                        {
                          color: !isFiltered
                            ? theme.accentBlue
                            : theme.textPrimary,
                        },
                      ]}
                    >
                      すべてのラベル
                    </Text>
                  </View>
                  <View style={styles.optionRight}>
                    <Text style={[styles.optionCount, { color: theme.textMuted }]}>
                      {activeIdeaCount}
                    </Text>
                    {!isFiltered && (
                      <Ionicons
                        name="checkmark"
                        size={17}
                        color={theme.accentBlue}
                      />
                    )}
                  </View>
                </Pressable>
              )}

              {/* 各ラベル（複数選択チェックボックス） */}
              {filteredLabels.map((label) => {
                const palette = getLabelColorStyle(label.colorKey, theme.isDark);
                const isSelected =
                  !showArchived && selectedLabelIds.includes(label.id);
                const count = labelCounts.get(label.id) || 0;
                return (
                  <Pressable
                    key={label.id}
                    onPress={() => onToggleLabel(label.id)}
                    style={({ pressed }) => [
                      styles.optionRow,
                      {
                        backgroundColor: isSelected
                          ? palette.bg
                          : pressed
                          ? theme.bgInput
                          : "transparent",
                      },
                    ]}
                  >
                    <View style={styles.optionLeft}>
                      <View
                        style={[
                          styles.checkbox,
                          {
                            borderColor: isSelected
                              ? palette.text
                              : theme.borderStrong,
                            backgroundColor: isSelected
                              ? palette.text
                              : "transparent",
                          },
                        ]}
                      >
                        {isSelected && (
                          <Ionicons name="checkmark" size={12} color="#FFFFFF" />
                        )}
                      </View>
                      <View
                        style={[styles.dotLg, { backgroundColor: palette.dot }]}
                      />
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.optionText,
                          {
                            color: isSelected
                              ? palette.text
                              : theme.textPrimary,
                          },
                        ]}
                      >
                        {label.name}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.optionCount,
                        {
                          color: isSelected ? palette.text : theme.textMuted,
                        },
                      ]}
                    >
                      {count}
                    </Text>
                  </Pressable>
                );
              })}

              {filteredLabels.length === 0 && (
                <Text style={[styles.emptySearchText, { color: theme.textMuted }]}>
                  一致するラベルがありません
                </Text>
              )}

              {/* アーカイブ */}
              {!labelQuery.trim() && (
                <>
                  <View
                    style={[
                      styles.divider,
                      { backgroundColor: theme.borderSubtle },
                    ]}
                  />
                  <Pressable
                    onPress={() => {
                      onSelectArchived();
                      closeModal();
                    }}
                    style={({ pressed }) => [
                      styles.optionRow,
                      {
                        backgroundColor: showArchived
                          ? theme.bgChip
                          : pressed
                          ? theme.bgInput
                          : "transparent",
                      },
                    ]}
                  >
                    <View style={styles.optionLeft}>
                      <Ionicons
                        name="archive-outline"
                        size={16}
                        color={theme.textSecondary}
                      />
                      <Text
                        style={[styles.optionText, { color: theme.textPrimary }]}
                      >
                        アーカイブ
                      </Text>
                    </View>
                    <View style={styles.optionRight}>
                      <Text
                        style={[styles.optionCount, { color: theme.textMuted }]}
                      >
                        {archivedIdeaCount}
                      </Text>
                      {showArchived && (
                        <Ionicons
                          name="checkmark"
                          size={17}
                          color={theme.accentBlue}
                        />
                      )}
                    </View>
                  </Pressable>
                </>
              )}
            </ScrollView>

            <View
              style={[
                styles.dropdownFooter,
                { borderTopColor: theme.borderSubtle },
              ]}
            >
              <View style={styles.footerTopRow}>
                <Pressable
                  onPress={() => {
                    closeModal();
                    onOpenLabelManager();
                  }}
                  style={[
                    styles.manageBtn,
                    {
                      backgroundColor: theme.bgInput,
                      borderColor: theme.borderSubtle,
                    },
                  ]}
                >
                  <Ionicons
                    name="pricetags-outline"
                    size={15}
                    color={theme.textSecondary}
                  />
                  <Text
                    style={[styles.manageBtnText, { color: theme.textSecondary }]}
                  >
                    ラベル管理
                  </Text>
                </Pressable>

                <Pressable
                  onPress={closeModal}
                  style={[
                    styles.doneBtn,
                    { backgroundColor: theme.accentBlue },
                  ]}
                >
                  <Text style={styles.doneBtnText}>
                    {selectedLabels.length > 0 && !showArchived
                      ? `決定（${selectedLabels.length}件選択）`
                      : "閉じる"}
                  </Text>
                </Pressable>
              </View>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    height: 40,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
  },
  triggerLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minWidth: 0,
  },
  multiDotsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  triggerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  resetBtn: {
    padding: 1,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 999,
  },
  dotLg: {
    width: 9,
    height: 9,
    borderRadius: 999,
  },
  triggerText: {
    fontSize: 13.5,
    fontWeight: "700",
    flexShrink: 1,
  },
  countPill: {
    paddingHorizontal: 7,
    paddingVertical: 1.5,
    borderRadius: 999,
  },
  countPillText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  modalOverlay: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  dropdownCard: {
    width: "100%",
    maxWidth: 400,
    borderRadius: 20,
    borderWidth: 1,
    overflow: "hidden",
    shadowColor: "#000000",
    shadowOpacity: 0.22,
    shadowOffset: { width: 0, height: 12 },
    shadowRadius: 24,
    elevation: 12,
  },
  dropdownHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
  },
  dropdownTitle: {
    fontSize: 15.5,
    fontWeight: "700",
  },
  dropdownSubtitle: {
    fontSize: 11.5,
    marginTop: 2,
  },
  closeBtn: {
    width: 28,
    height: 28,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  matchModeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    marginBottom: 8,
    gap: 8,
  },
  matchModeLabel: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  matchModeSegment: {
    flexDirection: "row",
    borderRadius: 999,
    borderWidth: 1,
    padding: 2,
    gap: 2,
  },
  matchModeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  matchModeBtnText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginHorizontal: 14,
    marginBottom: 8,
    paddingHorizontal: 11,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    paddingVertical: 0,
  },
  optionsList: {
    maxHeight: 310,
    paddingHorizontal: 10,
  },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 12,
    marginBottom: 3,
  },
  optionLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    minWidth: 0,
  },
  optionRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1.6,
    alignItems: "center",
    justifyContent: "center",
  },
  optionText: {
    fontSize: 14,
    fontWeight: "600",
    flexShrink: 1,
  },
  optionCount: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  emptySearchText: {
    fontSize: 13,
    textAlign: "center",
    paddingVertical: 18,
  },
  divider: {
    height: 1,
    marginVertical: 6,
    marginHorizontal: 6,
  },
  dropdownFooter: {
    padding: 12,
    borderTopWidth: 1,
  },
  footerTopRow: {
    flexDirection: "row",
    gap: 8,
  },
  manageBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  manageBtnText: {
    fontSize: 13,
    fontWeight: "700",
  },
  doneBtn: {
    flex: 1.25,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    borderRadius: 12,
  },
  doneBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
});
