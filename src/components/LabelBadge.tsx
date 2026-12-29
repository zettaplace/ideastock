/**
 * IdeaStock - Pastel Label Badge Component
 */

import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { AppTheme, getLabelColorStyle } from "../theme/colors";
import { LabelColorKey } from "../types/idea";

interface LabelBadgeProps {
  name: string;
  colorKey: LabelColorKey;
  theme: AppTheme;
  size?: "sm" | "md";
  selected?: boolean;
  isNewBadge?: boolean;
  count?: number;
  onPress?: () => void;
}

export function LabelBadge({
  name,
  colorKey,
  theme,
  size = "sm",
  selected = false,
  isNewBadge = false,
  count,
  onPress,
}: LabelBadgeProps) {
  const palette = getLabelColorStyle(colorKey, theme.isDark);
  const isMd = size === "md";

  const content = (
    <View
      style={[
        styles.badge,
        isMd ? styles.badgeMd : styles.badgeSm,
        {
          backgroundColor: selected ? palette.text : palette.bg,
          borderColor: selected ? palette.text : palette.border,
        },
      ]}
    >
      <View
        style={[
          styles.dot,
          { backgroundColor: selected ? "#FFFFFF" : palette.dot },
        ]}
      />
      <Text
        numberOfLines={1}
        style={[
          styles.text,
          isMd ? styles.textMd : styles.textSm,
          { color: selected ? "#FFFFFF" : palette.text },
        ]}
      >
        {name}
      </Text>
      {typeof count === "number" && (
        <Text
          style={[
            styles.count,
            { color: selected ? "rgba(255,255,255,0.86)" : palette.text },
          ]}
        >
          {count}
        </Text>
      )}
      {isNewBadge && (
        <View
          style={[
            styles.newTag,
            {
              backgroundColor: selected
                ? "rgba(255,255,255,0.24)"
                : theme.isDark
                ? "rgba(255,255,255,0.14)"
                : "rgba(255,255,255,0.75)",
            },
          ]}
        >
          <Text
            style={[
              styles.newTagText,
              { color: selected ? "#FFFFFF" : palette.text },
            ]}
          >
            NEW
          </Text>
        </View>
      )}
    </View>
  );

  if (!onPress) {
    return content;
  }

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`ラベル ${name}`}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 999,
    alignSelf: "flex-start",
  },
  badgeSm: {
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    gap: 5,
  },
  badgeMd: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    gap: 6,
  },
  dot: {
    width: 6.5,
    height: 6.5,
    borderRadius: 999,
  },
  text: {
    fontWeight: "600",
    maxWidth: 160,
  },
  textSm: {
    fontSize: 11.5,
  },
  textMd: {
    fontSize: 13,
  },
  count: {
    fontSize: 11,
    fontWeight: "700",
    opacity: 0.78,
  },
  newTag: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 999,
  },
  newTagText: {
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  pressed: {
    opacity: 0.78,
    transform: [{ scale: 0.97 }],
  },
});
