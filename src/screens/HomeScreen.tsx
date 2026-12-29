/**
 * IdeaStock - Home Screen
 *
 * Androidの片手操作を最優先に設計したメイン画面:
 * - 上部: ヘッダー + キーワード検索バー + 横スクロールのラベルフィルタチップ
 * - 中央: 見返しやすいアイデアカード一覧
 * - 下部: 親指で押しやすい常設フローティングドック（大きなマイクボタン + テキスト入力ボタン）
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as Haptics from "expo-haptics";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AISettingsSheet } from "../components/AISettingsSheet";
import { CloudSyncSheet } from "../components/CloudSyncSheet";
import { IdeaCard } from "../components/IdeaCard";
import { IdeaDetailSheet } from "../components/IdeaDetailSheet";
import {
  IdeaQuickCaptureSheet,
  SaveCapturedIdeaPayload,
} from "../components/IdeaQuickCaptureSheet";
import {
  LabelFilterDropdown,
  LabelMatchMode,
} from "../components/LabelFilterDropdown";
import { LabelManagerSheet } from "../components/LabelManagerSheet";
import {
  DEFAULT_GEMINI_MODEL,
  getAIConfigStatus,
  loadLocalAICredentials,
} from "../services/aiParserService";
import {
  loadLastSyncedAt,
  loadSupabaseConfig,
  loadSupabaseSession,
  SupabaseConfig,
  SupabaseSession,
  syncWithSupabase,
} from "../services/supabaseSyncService";
import { ideaRepository } from "../storage/ideaRepository";
import { AppTheme } from "../theme/colors";
import { Idea, InputSource, Label, LabelColorKey } from "../types/idea";
import { exportIdeasToCsv } from "../utils/csvExport";
import { generateId } from "../utils/idAndDate";

interface HomeScreenProps {
  theme: AppTheme;
  onToggleTheme: () => void;
}

export function HomeScreen({ theme, onToggleTheme }: HomeScreenProps) {
  const insets = useSafeAreaInsets();

  const [isBooting, setIsBooting] = useState(true);
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [labels, setLabels] = useState<Label[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedLabelIds, setSelectedLabelIds] = useState<string[]>([]);
  const [showArchived, setShowArchived] = useState(false);
  const [labelMatchMode, setLabelMatchMode] = useState<LabelMatchMode>("or");
  const [forceMockAI, setForceMockAI] = useState(false);

  // Modals / Bottom Sheets
  const [captureVisible, setCaptureVisible] = useState(false);
  const [captureMode, setCaptureMode] = useState<InputSource>("voice");
  const [selectedIdea, setSelectedIdea] = useState<Idea | null>(null);
  const [labelManagerVisible, setLabelManagerVisible] = useState(false);
  const [aiSettingsVisible, setAiSettingsVisible] = useState(false);
  const [runtimeGeminiKey, setRuntimeGeminiKey] = useState("");
  const [runtimeGeminiModel, setRuntimeGeminiModel] = useState(DEFAULT_GEMINI_MODEL);
  const [cloudSyncVisible, setCloudSyncVisible] = useState(false);
  const [supabaseConfig, setSupabaseConfig] = useState<SupabaseConfig | null>(null);
  const [supabaseSession, setSupabaseSession] = useState<SupabaseSession | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestDataRef = useRef<{ ideas: Idea[]; labels: Label[] }>({
    ideas: [],
    labels: [],
  });
  const syncAuthRef = useRef<{
    config: SupabaseConfig | null;
    session: SupabaseSession | null;
  }>({ config: null, session: null });

  latestDataRef.current = { ideas, labels };
  syncAuthRef.current = { config: supabaseConfig, session: supabaseSession };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 2600);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (autoSyncTimerRef.current) clearTimeout(autoSyncTimerRef.current);
    };
  }, []);

  const performCloudSync = async (
    overrideConfig?: SupabaseConfig,
    overrideSession?: SupabaseSession,
    silent = false
  ) => {
    const activeConfig = overrideConfig ?? syncAuthRef.current.config;
    const activeSession = overrideSession ?? syncAuthRef.current.session;
    if (!activeConfig || !activeSession) return;

    setIsSyncing(true);
    try {
      const { ideas: curIdeas, labels: curLabels } = latestDataRef.current;
      const { result, session: refreshedSession } = await syncWithSupabase(
        activeConfig,
        activeSession,
        curIdeas,
        curLabels
      );
      setSupabaseSession(refreshedSession);
      setIdeas(result.ideas);
      setLabels(result.labels);
      setLastSyncedAt(result.syncedAt);
      await Promise.all([
        ideaRepository.saveIdeas(result.ideas),
        ideaRepository.saveLabels(result.labels),
      ]);
      if (!silent) {
        showToast("クラウドと同期しました");
      }
    } catch (err) {
      if (!silent) {
        throw err;
      }
      console.warn("[IdeaStock] 自動同期エラー:", err);
    } finally {
      setIsSyncing(false);
    }
  };

  const scheduleAutoSync = () => {
    if (!syncAuthRef.current.config || !syncAuthRef.current.session) return;
    if (autoSyncTimerRef.current) {
      clearTimeout(autoSyncTimerRef.current);
    }
    autoSyncTimerRef.current = setTimeout(() => {
      performCloudSync(undefined, undefined, true).catch(() => {});
    }, 1000);
  };

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [
          { ideas: loadedIdeas, labels: loadedLabels },
          mockFlag,
          loadedAiCreds,
          loadedConfig,
          loadedSession,
          loadedLastSync,
        ] = await Promise.all([
          ideaRepository.initialize(),
          ideaRepository.getForceMockMode(),
          loadLocalAICredentials(),
          loadSupabaseConfig(),
          loadSupabaseSession(),
          loadLastSyncedAt(),
        ]);
        if (!mounted) return;
        setIdeas(loadedIdeas);
        setLabels(loadedLabels);
        latestDataRef.current = { ideas: loadedIdeas, labels: loadedLabels };
        setForceMockAI(mockFlag);
        setRuntimeGeminiKey(loadedAiCreds.apiKey);
        setRuntimeGeminiModel(loadedAiCreds.model);
        setSupabaseConfig(loadedConfig);
        setSupabaseSession(loadedSession);
        setLastSyncedAt(loadedLastSync);

        if (loadedConfig && loadedSession) {
          syncAuthRef.current = { config: loadedConfig, session: loadedSession };
          performCloudSync(loadedConfig, loadedSession, true).catch(() => {});
        }
      } finally {
        if (mounted) setIsBooting(false);
      }
    })();
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const persistIdeas = (next: Idea[]) => {
    setIdeas(next);
    latestDataRef.current = { ...latestDataRef.current, ideas: next };
    ideaRepository.saveIdeas(next).catch((err) => {
      console.warn("[IdeaStock] アイデア保存エラー:", err);
    });
    scheduleAutoSync();
  };

  const persistLabels = (next: Label[]) => {
    setLabels(next);
    latestDataRef.current = { ...latestDataRef.current, labels: next };
    ideaRepository.saveLabels(next).catch((err) => {
      console.warn("[IdeaStock] ラベル保存エラー:", err);
    });
    scheduleAutoSync();
  };

  const aiStatus = useMemo(
    () => getAIConfigStatus(forceMockAI, runtimeGeminiKey, runtimeGeminiModel),
    [forceMockAI, runtimeGeminiKey, runtimeGeminiModel]
  );

  const handleSetForceMockMode = (next: boolean) => {
    setForceMockAI(next);
    ideaRepository.setForceMockMode(next).catch(() => {});
    Haptics.selectionAsync().catch(() => {});
  };

  const openQuickCapture = (mode: InputSource) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setCaptureMode(mode);
    setCaptureVisible(true);
  };

  /**
   * 新規ラベル作成ヘルパー（既存と同名なら再利用してIDを返す）
   */
  const ensureLabelsCreated = (
    currentLabels: Label[],
    toCreate: Array<{ name: string; colorKey: LabelColorKey }>
  ): { nextLabels: Label[]; createdIds: string[] } => {
    if (!toCreate || toCreate.length === 0) {
      return { nextLabels: currentLabels, createdIds: [] };
    }
    const updated = [...currentLabels];
    const createdIds: string[] = [];
    const nowIso = new Date().toISOString();

    for (const item of toCreate) {
      const trimmed = item.name.trim();
      if (!trimmed) continue;
      const existing = updated.find(
        (l) => l.name.toLowerCase() === trimmed.toLowerCase()
      );
      if (existing) {
        createdIds.push(existing.id);
      } else {
        const newLabel: Label = {
          id: generateId("lbl"),
          name: trimmed,
          colorKey: item.colorKey,
          createdAt: nowIso,
          updatedAt: nowIso,
          syncStatus: "pending",
          version: 1,
        };
        updated.push(newLabel);
        createdIds.push(newLabel.id);
      }
    }
    return { nextLabels: updated, createdIds };
  };

  const handleSaveCapturedIdea = (payload: SaveCapturedIdeaPayload) => {
    const { nextLabels, createdIds } = ensureLabelsCreated(
      labels,
      payload.newLabelsToCreate
    );
    if (nextLabels !== labels) {
      persistLabels(nextLabels);
    }

    const mergedLabelIds = Array.from(
      new Set([...payload.selectedExistingLabelIds, ...createdIds])
    );

    const nowIso = new Date().toISOString();
    const newIdea: Idea = {
      id: generateId("idea"),
      title: payload.title,
      body: payload.body,
      rawTranscript: payload.rawTranscript,
      labelIds: mergedLabelIds,
      source: payload.source,
      isArchived: false,
      createdAt: nowIso,
      updatedAt: nowIso,
      syncStatus: "pending",
      version: 1,
    };

    persistIdeas([newIdea, ...ideas]);
    setCaptureVisible(false);
    if (showArchived) {
      setShowArchived(false);
    }
  };

  const handleUpdateIdea = (
    ideaId: string,
    updates: {
      title: string;
      body: string;
      labelIds: string[];
      newLabelsToCreate?: Array<{ name: string; colorKey: LabelColorKey }>;
    }
  ) => {
    const { nextLabels, createdIds } = ensureLabelsCreated(
      labels,
      updates.newLabelsToCreate || []
    );
    if (nextLabels !== labels) {
      persistLabels(nextLabels);
    }

    const mergedLabelIds = Array.from(new Set([...updates.labelIds, ...createdIds]));
    const nowIso = new Date().toISOString();

    const nextIdeas = ideas.map((item) =>
      item.id === ideaId
        ? {
            ...item,
            title: updates.title,
            body: updates.body,
            labelIds: mergedLabelIds,
            updatedAt: nowIso,
            syncStatus: "pending" as const,
            version: item.version + 1,
          }
        : item
    );
    persistIdeas(nextIdeas);
  };

  const handleToggleArchive = (ideaId: string) => {
    const target = ideas.find((i) => i.id === ideaId);
    const willArchive = target ? !target.isArchived : true;
    const nowIso = new Date().toISOString();
    const nextIdeas = ideas.map((item) =>
      item.id === ideaId
        ? {
            ...item,
            isArchived: !item.isArchived,
            updatedAt: nowIso,
            syncStatus: "pending" as const,
            version: item.version + 1,
          }
        : item
    );
    persistIdeas(nextIdeas);
    showToast(
      willArchive
        ? "アーカイブに移動しました（ツールバーの📦から見返せます）"
        : "通常一覧に戻しました"
    );
  };

  const handleDeleteIdea = (ideaId: string) => {
    const nowIso = new Date().toISOString();
    // クラウド同期のため論理削除トゥームストーンを保持（未同期ならそのまま除去）
    if (supabaseSession) {
      persistIdeas(
        ideas.map((item) =>
          item.id === ideaId
            ? {
                ...item,
                deletedAt: nowIso,
                updatedAt: nowIso,
                syncStatus: "pending" as const,
                version: item.version + 1,
              }
            : item
        )
      );
    } else {
      persistIdeas(ideas.filter((item) => item.id !== ideaId));
    }
    showToast("アイデアを完全削除しました");
  };

  const handleCreateLabel = (name: string, colorKey: LabelColorKey) => {
    const nowIso = new Date().toISOString();
    const created: Label = {
      id: generateId("lbl"),
      name,
      colorKey,
      createdAt: nowIso,
      updatedAt: nowIso,
      syncStatus: "pending",
      version: 1,
    };
    persistLabels([...labels, created]);
  };

  const handleUpdateLabel = (
    labelId: string,
    name: string,
    colorKey: LabelColorKey
  ) => {
    const nowIso = new Date().toISOString();
    persistLabels(
      labels.map((label) =>
        label.id === labelId
          ? {
              ...label,
              name,
              colorKey,
              updatedAt: nowIso,
              syncStatus: "pending",
              version: label.version + 1,
            }
          : label
      )
    );
  };

  const handleDeleteLabel = (labelId: string) => {
    const nowIso = new Date().toISOString();
    if (supabaseSession) {
      persistLabels(
        labels.map((l) =>
          l.id === labelId
            ? {
                ...l,
                deletedAt: nowIso,
                updatedAt: nowIso,
                syncStatus: "pending" as const,
                version: l.version + 1,
              }
            : l
        )
      );
    } else {
      persistLabels(labels.filter((l) => l.id !== labelId));
    }
    persistIdeas(
      ideas.map((idea) =>
        idea.labelIds.includes(labelId)
          ? {
              ...idea,
              labelIds: idea.labelIds.filter((id) => id !== labelId),
              updatedAt: nowIso,
              syncStatus: "pending" as const,
              version: idea.version + 1,
            }
          : idea
      )
    );
    setSelectedLabelIds((prev) => prev.filter((id) => id !== labelId));
  };

  const handleToggleFilterLabel = (labelId: string) => {
    setShowArchived(false);
    setSelectedLabelIds((prev) =>
      prev.includes(labelId)
        ? prev.filter((id) => id !== labelId)
        : [...prev, labelId]
    );
  };

  const handleSelectAllLabels = () => {
    setShowArchived(false);
    setSelectedLabelIds([]);
  };

  const handleSelectArchived = () => {
    setShowArchived(true);
    setSelectedLabelIds([]);
  };

  const visibleIdeas = useMemo(
    () => ideas.filter((i) => !i.deletedAt),
    [ideas]
  );
  const visibleLabels = useMemo(
    () => labels.filter((l) => !l.deletedAt),
    [labels]
  );

  const activeIdeaCount = useMemo(
    () => visibleIdeas.filter((i) => !i.isArchived).length,
    [visibleIdeas]
  );
  const archivedIdeaCount = useMemo(
    () => visibleIdeas.filter((i) => i.isArchived).length,
    [visibleIdeas]
  );

  const labelCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const idea of visibleIdeas) {
      if (idea.isArchived) continue;
      for (const lid of idea.labelIds) {
        map.set(lid, (map.get(lid) || 0) + 1);
      }
    }
    return map;
  }, [visibleIdeas]);

  const filteredIdeas = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return visibleIdeas.filter((idea) => {
      if (showArchived) {
        if (!idea.isArchived) return false;
      } else {
        if (idea.isArchived) return false;
        if (selectedLabelIds.length > 0) {
          const matchesLabels =
            labelMatchMode === "and"
              ? selectedLabelIds.every((lid) => idea.labelIds.includes(lid))
              : selectedLabelIds.some((lid) => idea.labelIds.includes(lid));
          if (!matchesLabels) return false;
        }
      }

      if (!q) return true;
      const inTitle = idea.title.toLowerCase().includes(q);
      const inBody = idea.body.toLowerCase().includes(q);
      const inLabels = idea.labelIds.some((lid) => {
        const lbl = visibleLabels.find((l) => l.id === lid);
        return lbl ? lbl.name.toLowerCase().includes(q) : false;
      });
      return inTitle || inBody || inLabels;
    });
  }, [visibleIdeas, visibleLabels, showArchived, selectedLabelIds, labelMatchMode, searchQuery]);

  const handleExportCsv = async () => {
    const targetIdeas = filteredIdeas.length > 0 ? filteredIdeas : visibleIdeas;
    try {
      const result = await exportIdeasToCsv(targetIdeas, visibleLabels);
      if (result.method === "empty") {
        showToast("エクスポートするアイデアがありません");
        return;
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      showToast(
        result.method === "download"
          ? `${result.count}件をCSVダウンロードしました`
          : `${result.count}件のCSV共有を開きました`
      );
    } catch {
      showToast("CSVエクスポートに失敗しました");
    }
  };

  if (isBooting) {
    return (
      <View style={[styles.bootScreen, { backgroundColor: theme.bgPage }]}>
        <ActivityIndicator size="large" color={theme.accentBlue} />
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: theme.bgPage }]}>
      {/* 上部ヘッダー */}
      <View
        style={[
          styles.header,
          {
            paddingTop: Math.max(insets.top, 12) + 6,
            backgroundColor: theme.bgPage,
          },
        ]}
      >
        <View style={styles.brandGroup}>
          <View
            style={[
              styles.brandIcon,
              {
                backgroundColor: "#FACC15",
                borderColor: theme.isDark ? "#EAB308" : "#EAB308",
              },
            ]}
          >
            <Ionicons name="bulb" size={20} color="#422006" />
          </View>
          <View>
            <Text style={[styles.brandTitle, { color: theme.textPrimary }]}>
              IdeaStock
            </Text>
            <Text style={[styles.brandSub, { color: theme.textMuted }]}>
              {activeIdeaCount}件のアイデアをストック中
            </Text>
          </View>
        </View>

        <View style={styles.headerActions}>
          <Pressable
            onPress={() => setCloudSyncVisible(true)}
            style={[
              styles.iconBtn,
              {
                backgroundColor: supabaseSession
                  ? theme.accentTealSoft
                  : theme.bgSurface,
                borderColor: supabaseSession
                  ? theme.accentTealBorder
                  : theme.borderSubtle,
              },
            ]}
            accessibilityLabel="クラウド同期設定を開く"
          >
            {isSyncing ? (
              <ActivityIndicator size="small" color={theme.accentTeal} />
            ) : (
              <Ionicons
                name={supabaseSession ? "cloud-done-outline" : "cloud-outline"}
                size={18}
                color={supabaseSession ? theme.accentTeal : theme.textPrimary}
              />
            )}
          </Pressable>

          <Pressable
            onPress={() => setAiSettingsVisible(true)}
            style={[
              styles.aiStatusChip,
              {
                backgroundColor:
                  aiStatus.mode === "mock"
                    ? theme.accentTealSoft
                    : theme.accentBlueSoft,
                borderColor:
                  aiStatus.mode === "mock"
                    ? theme.accentTealBorder
                    : theme.accentBlueBorder,
              },
            ]}
            accessibilityLabel="AI・音声設定を開く"
          >
            <Ionicons
              name="sparkles"
              size={12}
              color={
                aiStatus.mode === "mock" ? theme.accentTeal : theme.accentBlue
              }
            />
            <Text
              style={[
                styles.aiStatusText,
                {
                  color:
                    aiStatus.mode === "mock" ? theme.accentTeal : theme.accentBlue,
                },
              ]}
            >
              {aiStatus.mode === "mock" ? "AI設定" : "Gemini AI"}
            </Text>
          </Pressable>

          <Pressable
            onPress={onToggleTheme}
            style={[
              styles.iconBtn,
              {
                backgroundColor: theme.bgSurface,
                borderColor: theme.borderSubtle,
              },
            ]}
            accessibilityLabel="ダークモード切り替え"
          >
            <Ionicons
              name={theme.isDark ? "sunny-outline" : "moon-outline"}
              size={18}
              color={theme.textPrimary}
            />
          </Pressable>

          <Pressable
            onPress={() => setLabelManagerVisible(true)}
            style={[
              styles.iconBtn,
              {
                backgroundColor: theme.bgSurface,
                borderColor: theme.borderSubtle,
              },
            ]}
            accessibilityLabel="ラベル管理を開く"
          >
            <Ionicons name="pricetags-outline" size={18} color={theme.textPrimary} />
          </Pressable>
        </View>
      </View>

      {/* キーワード検索バー */}
      <View style={styles.searchSection}>
        <View
          style={[
            styles.searchBox,
            {
              backgroundColor: theme.bgSurface,
              borderColor: theme.borderSubtle,
            },
          ]}
        >
          <Ionicons name="search" size={18} color={theme.textMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="タイトル・本文・ラベルで検索..."
            placeholderTextColor={theme.textMuted}
            returnKeyType="search"
            style={[styles.searchInput, { color: theme.textPrimary }]}
          />
          {Boolean(searchQuery) && (
            <Pressable
              onPress={() => setSearchQuery("")}
              hitSlop={8}
              accessibilityLabel="検索キーワードをクリア"
            >
              <Ionicons name="close-circle" size={18} color={theme.textMuted} />
            </Pressable>
          )}
        </View>
      </View>

      {/* 省スペース・ラベルプルダウン & アーカイブ & CSVエクスポートバー */}
      <View style={styles.toolbarRow}>
        <LabelFilterDropdown
          labels={visibleLabels}
          selectedLabelIds={selectedLabelIds}
          showArchived={showArchived}
          matchMode={labelMatchMode}
          activeIdeaCount={activeIdeaCount}
          archivedIdeaCount={archivedIdeaCount}
          matchedIdeaCount={filteredIdeas.length}
          labelCounts={labelCounts}
          theme={theme}
          onToggleLabel={handleToggleFilterLabel}
          onSelectAll={handleSelectAllLabels}
          onSelectArchived={handleSelectArchived}
          onChangeMatchMode={setLabelMatchMode}
          onOpenLabelManager={() => setLabelManagerVisible(true)}
        />

        <Pressable
          onPress={() => {
            if (showArchived) {
              handleSelectAllLabels();
            } else {
              handleSelectArchived();
            }
          }}
          style={({ pressed }) => [
            styles.toolbarBtn,
            {
              backgroundColor: showArchived
                ? theme.accentBlue
                : theme.bgSurface,
              borderColor: showArchived
                ? theme.accentBlue
                : theme.borderSubtle,
              opacity: pressed ? 0.8 : 1,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel="アーカイブ一覧を切り替え"
        >
          <Ionicons
            name={showArchived ? "archive" : "archive-outline"}
            size={16}
            color={showArchived ? "#FFFFFF" : theme.textSecondary}
          />
          <Text
            style={[
              styles.toolbarBtnText,
              { color: showArchived ? "#FFFFFF" : theme.textPrimary },
            ]}
          >
            {archivedIdeaCount}
          </Text>
        </Pressable>

        <Pressable
          onPress={handleExportCsv}
          style={({ pressed }) => [
            styles.toolbarBtn,
            {
              backgroundColor: theme.bgSurface,
              borderColor: theme.borderSubtle,
              opacity: pressed ? 0.8 : 1,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel="CSVでエクスポート"
        >
          <Ionicons name="download-outline" size={16} color={theme.accentTeal} />
          <Text style={[styles.toolbarBtnText, { color: theme.textPrimary }]}>
            CSV
          </Text>
        </Pressable>
      </View>

      {/* アーカイブ表示中バナー */}
      {showArchived && (
        <View style={styles.archiveBannerWrap}>
          <View
            style={[
              styles.archiveBanner,
              {
                backgroundColor: theme.bgChip,
                borderColor: theme.borderSubtle,
              },
            ]}
          >
            <View style={styles.archiveBannerLeft}>
              <Ionicons name="archive" size={15} color={theme.accentBlue} />
              <Text
                style={[styles.archiveBannerText, { color: theme.textPrimary }]}
              >
                アーカイブ済み（{archivedIdeaCount}件）を表示中
              </Text>
            </View>
            <Pressable
              onPress={handleSelectAllLabels}
              style={[
                styles.archiveBackBtn,
                { backgroundColor: theme.bgSurface, borderColor: theme.borderSubtle },
              ]}
            >
              <Text style={[styles.archiveBackText, { color: theme.accentBlue }]}>
                通常一覧へ戻る
              </Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* アイデア一覧 */}
      <FlatList
        data={filteredIdeas}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: Math.max(insets.bottom, 16) + 116 },
        ]}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <IdeaCard
            idea={item}
            labels={visibleLabels}
            theme={theme}
            onPress={(clicked) => setSelectedIdea(clicked)}
          />
        )}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <View
              style={[
                styles.emptyIconCircle,
                { backgroundColor: theme.accentBlueSoft },
              ]}
            >
              <Ionicons
                name={
                  showArchived
                    ? "archive-outline"
                    : searchQuery
                    ? "search-outline"
                    : "bulb-outline"
                }
                size={30}
                color={theme.accentBlue}
              />
            </View>
            <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>
              {showArchived
                ? "アーカイブ済みのアイデアはありません"
                : searchQuery || selectedLabelIds.length > 0
                ? "一致するアイデアが見つかりませんでした"
                : "最初のひらめきをストックしましょう"}
            </Text>
            <Text style={[styles.emptyDesc, { color: theme.textMuted }]}>
              下の大きなマイクボタンをタップすると、話した内容を自動で要約＆ラベル整理します。
            </Text>
          </View>
        }
      />

      {/* 下部フローティング・クイックキャプチャバー（片手親指操作向け） */}
      <View
        pointerEvents="box-none"
        style={[
          styles.floatingDockContainer,
          { paddingBottom: Math.max(insets.bottom, 14) + 6 },
        ]}
      >
        <View
          style={[
            styles.floatingDock,
            {
              backgroundColor: theme.bgSurface,
              borderColor: theme.borderSubtle,
            },
          ]}
        >
          <Pressable
            onPress={() => openQuickCapture("voice")}
            style={({ pressed }) => [
              styles.voiceFabBtn,
              {
                backgroundColor: theme.accentBlue,
                shadowColor: theme.fabShadow,
                transform: [{ scale: pressed ? 0.96 : 1 }],
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel="音声でアイデアを録音"
          >
            <Ionicons name="mic" size={24} color="#FFFFFF" />
            <Text style={styles.voiceFabText}>声でメモ</Text>
          </Pressable>

          <Pressable
            onPress={() => openQuickCapture("text")}
            style={({ pressed }) => [
              styles.textCaptureBtn,
              {
                backgroundColor: theme.bgInput,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel="テキストでアイデアを入力"
          >
            <Ionicons name="create-outline" size={20} color={theme.accentBlue} />
            <Text style={[styles.textCaptureLabel, { color: theme.textPrimary }]}>
              テキスト入力
            </Text>
          </Pressable>
        </View>
      </View>

      {/* トースト通知 */}
      {Boolean(toastMessage) && (
        <View
          pointerEvents="none"
          style={[
            styles.toastWrap,
            { bottom: Math.max(insets.bottom, 14) + 86 },
          ]}
        >
          <View
            style={[
              styles.toastPill,
              {
                backgroundColor: theme.isDark ? "#F1F5F9" : "#0F172A",
              },
            ]}
          >
            <Ionicons
              name="checkmark-circle"
              size={15}
              color={theme.isDark ? "#0D9488" : "#2DD4BF"}
            />
            <Text
              style={[
                styles.toastText,
                { color: theme.isDark ? "#0F172A" : "#FFFFFF" },
              ]}
            >
              {toastMessage}
            </Text>
          </View>
        </View>
      )}

      {/* ボトムシート群 */}
      <IdeaQuickCaptureSheet
        visible={captureVisible}
        initialMode={captureMode}
        existingLabels={visibleLabels}
        forceMockAI={forceMockAI}
        runtimeApiKey={runtimeGeminiKey}
        runtimeModel={runtimeGeminiModel}
        theme={theme}
        onClose={() => setCaptureVisible(false)}
        onSave={handleSaveCapturedIdea}
      />

      <IdeaDetailSheet
        idea={selectedIdea}
        labels={visibleLabels}
        forceMockAI={forceMockAI}
        runtimeApiKey={runtimeGeminiKey}
        runtimeModel={runtimeGeminiModel}
        theme={theme}
        onClose={() => setSelectedIdea(null)}
        onUpdate={handleUpdateIdea}
        onToggleArchive={handleToggleArchive}
        onDelete={handleDeleteIdea}
      />

      <AISettingsSheet
        visible={aiSettingsVisible}
        apiKey={runtimeGeminiKey}
        model={runtimeGeminiModel}
        forceMockAI={forceMockAI}
        theme={theme}
        onClose={() => setAiSettingsVisible(false)}
        onSavedCredentials={(key, model) => {
          setRuntimeGeminiKey(key);
          setRuntimeGeminiModel(model);
          showToast(key ? "Gemini AI 設定を保存しました" : "ローカル整形モードに切り替えました");
        }}
        onToggleForceMock={handleSetForceMockMode}
      />

      <LabelManagerSheet
        visible={labelManagerVisible}
        labels={visibleLabels}
        ideas={visibleIdeas}
        theme={theme}
        onClose={() => setLabelManagerVisible(false)}
        onCreateLabel={handleCreateLabel}
        onUpdateLabel={handleUpdateLabel}
        onDeleteLabel={handleDeleteLabel}
      />

      <CloudSyncSheet
        visible={cloudSyncVisible}
        config={supabaseConfig}
        session={supabaseSession}
        lastSyncedAt={lastSyncedAt}
        isSyncing={isSyncing}
        theme={theme}
        onClose={() => setCloudSyncVisible(false)}
        onConfigChanged={setSupabaseConfig}
        onSessionChanged={setSupabaseSession}
        onRequestSync={(cfg, sess) => performCloudSync(cfg, sess, false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  bootScreen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingBottom: 10,
  },
  brandGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  brandIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  brandTitle: {
    fontSize: 20,
    fontWeight: "800",
    letterSpacing: -0.4,
  },
  brandSub: {
    fontSize: 11.5,
    fontWeight: "500",
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  aiStatusChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  aiStatusText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  searchSection: {
    paddingHorizontal: 18,
    paddingBottom: 10,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 13,
    height: 44,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 0,
  },
  toolbarRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 18,
    marginBottom: 10,
  },
  toolbarBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    height: 40,
    paddingHorizontal: 11,
    borderRadius: 12,
    borderWidth: 1,
  },
  toolbarBtnText: {
    fontSize: 13,
    fontWeight: "700",
  },
  archiveBannerWrap: {
    paddingHorizontal: 18,
    marginBottom: 8,
  },
  archiveBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
  },
  archiveBannerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flex: 1,
  },
  archiveBannerText: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  archiveBackBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  archiveBackText: {
    fontSize: 12,
    fontWeight: "700",
  },
  toastWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
    paddingHorizontal: 20,
  },
  toastPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    shadowColor: "#000000",
    shadowOpacity: 0.22,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 14,
    elevation: 8,
  },
  toastText: {
    fontSize: 13,
    fontWeight: "700",
  },
  listContent: {
    paddingHorizontal: 18,
    paddingTop: 6,
  },
  emptyState: {
    alignItems: "center",
    paddingHorizontal: 24,
    paddingTop: 56,
    gap: 10,
  },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "700",
    textAlign: "center",
  },
  emptyDesc: {
    fontSize: 13.5,
    lineHeight: 20,
    textAlign: "center",
  },
  floatingDockContainer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    paddingHorizontal: 18,
  },
  floatingDock: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    width: "100%",
    maxWidth: 420,
    padding: 8,
    borderRadius: 999,
    borderWidth: 1,
    shadowColor: "#0F172A",
    shadowOpacity: 0.14,
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 22,
    elevation: 10,
  },
  textCaptureBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    height: 54,
    borderRadius: 999,
  },
  textCaptureLabel: {
    fontSize: 14,
    fontWeight: "700",
  },
  voiceFabBtn: {
    flex: 1.25,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 54,
    borderRadius: 999,
    shadowOpacity: 0.32,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 14,
    elevation: 6,
  },
  voiceFabText: {
    color: "#FFFFFF",
    fontSize: 15.5,
    fontWeight: "800",
    letterSpacing: 0.2,
  },
});
