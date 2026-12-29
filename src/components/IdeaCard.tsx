/**
 * IdeaStock - Idea Card Component
 * タイトル・本文プレビュー（3行）・パステルラベルバッジ・作成日時を見やすく表示。
 */

import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { AppTheme } from "../theme/colors";
import { Idea, Label } from "../types/idea";
import { formatIdeaTimestamp } from "../utils/idAndDate";
import { LabelBadge } from "./LabelBadge";

interface IdeaCardProps {
  idea: Idea;
  labels: Label[];
  theme: AppTheme;
  onPress: (idea: Idea) => void;
}

export function IdeaCard({ idea, labels, theme, onPress }: IdeaCardProps) {
  const attachedLabels = idea.labelIds
    .map((id) => labels.find((l) => l.id === id))
    .filter((l): l is Label => Boolean(l));

  return (
    <Pressable
      onPress={() => onPress(idea)}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: theme.bgSurface,
          borderColor: theme.borderSubtle,
        },
        pressed && {
          backgroundColor: theme.bgSurfaceElevated,
          transform: [{ scale: 0.99 }],
        },
      ]}
      accessibilityRole="button"
      accessibilityLabel={`アイデア ${idea.title}`}
    >
      <View style={styles.headerRow}>
        <Text
          numberOfLines={2}
          style={[styles.title, { color: theme.textPrimary }]}
        >
          {idea.title}
        </Text>
        <View
          style={[
            styles.sourceIconWrap,
            {
              backgroundColor:
                idea.source === "voice"
                  ? theme.accentTealSoft
                  : theme.accentBlueSoft,
            },
          ]}
        >
          <Ionicons
            name={idea.source === "voice" ? "mic" : "create-outline"}
            size={13}
            color={
              idea.source === "voice" ? theme.accentTeal : theme.accentBlue
            }
          />
        </View>
      </View>

      {Boolean(idea.body.trim()) && (
        <Text
          numberOfLines={3}
          style={[styles.bodyPreview, { color: theme.textSecondary }]}
        >
          {idea.body}
        </Text>
      )}

      <View style={styles.footerRow}>
        <View style={styles.labelsWrap}>
          {attachedLabels.length > 0 ? (
            attachedLabels.map((label) => (
              <LabelBadge
                key={label.id}
                name={label.name}
                colorKey={label.colorKey}
                theme={theme}
                size="sm"
              />
            ))
          ) : (
            <Text style={[styles.noLabelText, { color: theme.textMuted }]}>
              ラベルなし
            </Text>
          )}
        </View>

        <View style={styles.metaRight}>
          {idea.isArchived && (
            <View
              style={[
                styles.archiveBadge,
                { backgroundColor: theme.bgChip },
              ]}
            >
              <Ionicons name="archive-outline" size={11} color={theme.textMuted} />
              <Text style={[styles.archiveText, { color: theme.textMuted }]}>
                アーカイブ
              </Text>
            </View>
          )}
          <Text style={[styles.timestamp, { color: theme.textMuted }]}>
            {formatIdeaTimestamp(idea.createdAt)}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    marginBottom: 12,
    shadowColor: "#0F172A",
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 12,
    elevation: 2,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 6,
  },
  title: {
    flex: 1,
    fontSize: 16,
    fontWeight: "700",
    lineHeight: 22.5,
    letterSpacing: -0.2,
  },
  sourceIconWrap: {
    width: 26,
    height: 26,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  bodyPreview: {
    fontSize: 13.8,
    lineHeight: 20.5,
    marginBottom: 12,
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 8,
  },
  labelsWrap: {
    flex: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  noLabelText: {
    fontSize: 11.5,
  },
  metaRight: {
    alignItems: "flex-end",
    gap: 4,
  },
  archiveBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  archiveText: {
    fontSize: 10.5,
    fontWeight: "600",
  },
  timestamp: {
    fontSize: 11.5,
    fontWeight: "500",
  },
});
