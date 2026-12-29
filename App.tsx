/**
 * IdeaStock - App Entry Point
 */

import React, { useEffect, useMemo, useState } from "react";
import { useColorScheme } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { HomeScreen } from "./src/screens/HomeScreen";
import { ideaRepository } from "./src/storage/ideaRepository";
import { DARK_THEME, LIGHT_THEME } from "./src/theme/colors";
import { ThemePreference } from "./src/types/idea";

export default function App() {
  const systemScheme = useColorScheme();
  const [themePref, setThemePref] = useState<ThemePreference>("system");

  useEffect(() => {
    ideaRepository
      .getThemePreference()
      .then((pref) => setThemePref(pref))
      .catch(() => {});
  }, []);

  const isDark = useMemo(() => {
    if (themePref === "dark") return true;
    if (themePref === "light") return false;
    return systemScheme === "dark";
  }, [themePref, systemScheme]);

  const theme = isDark ? DARK_THEME : LIGHT_THEME;

  const handleToggleTheme = () => {
    const next: ThemePreference = isDark ? "light" : "dark";
    setThemePref(next);
    ideaRepository.setThemePreference(next).catch(() => {});
  };

  return (
    <SafeAreaProvider>
      <StatusBar style={isDark ? "light" : "dark"} />
      <HomeScreen theme={theme} onToggleTheme={handleToggleTheme} />
    </SafeAreaProvider>
  );
}
