/**
 * IdeaStock - Cloud Sync & Account Bottom Sheet (Supabase)
 * PC・スマホ間で同じプライベートアイデアリストを同期するための設定・ログイン・手動同期シート。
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
import { AppTheme } from "../theme/colors";
import {
  clearSupabaseConfig,
  saveSupabaseConfig,
  signInWithSupabase,
  signOutFromSupabase,
  signUpWithSupabase,
  SupabaseConfig,
  SupabaseSession,
} from "../services/supabaseSyncService";
import { formatIdeaTimestamp } from "../utils/idAndDate";

interface CloudSyncSheetProps {
  visible: boolean;
  config: SupabaseConfig | null;
  session: SupabaseSession | null;
  lastSyncedAt: string | null;
  isSyncing: boolean;
  theme: AppTheme;
  onClose: () => void;
  onConfigChanged: (config: SupabaseConfig | null) => void;
  onSessionChanged: (session: SupabaseSession | null) => void;
  onRequestSync: (activeConfig?: SupabaseConfig, activeSession?: SupabaseSession) => Promise<void>;
}

export function CloudSyncSheet({
  visible,
  config,
  session,
  lastSyncedAt,
  isSyncing,
  theme,
  onClose,
  onConfigChanged,
  onSessionChanged,
  onRequestSync,
}: CloudSyncSheetProps) {
  const [urlInput, setUrlInput] = useState("");
  const [keyInput, setKeyInput] = useState("");
  const [showConfigForm, setShowConfigForm] = useState(false);

  const [authTab, setAuthTab] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setUrlInput(config?.url || "");
    setKeyInput(config?.anonKey || "");
    setShowConfigForm(!config);
    setErrorMsg(null);
    setInfoMsg(null);
  }, [visible, config]);

  const handleSaveConfig = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      const saved = await saveSupabaseConfig(urlInput, keyInput);
      onConfigChanged(saved);
      setShowConfigForm(false);
      setInfoMsg("Supabase 接続設定を保存しました。続けてログインしてください。");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "接続設定の保存に失敗しました。");
    } finally {
      setBusy(false);
    }
  };

  const handleAuthSubmit = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    if (!config) {
      setErrorMsg("先に Supabase の URL と Anon Key を設定してください。");
      setShowConfigForm(true);
      return;
    }
    if (!email.trim() || password.length < 6) {
      setErrorMsg("メールアドレスと6文字以上のパスワードを入力してください。");
      return;
    }

    setBusy(true);
    try {
      if (authTab === "signin") {
        const newSession = await signInWithSupabase(config, email, password);
        onSessionChanged(newSession);
        setPassword("");
        await onRequestSync(config, newSession);
        setInfoMsg("ログインしてクラウド同期を完了しました！");
      } else {
        const { session: newSession, needsEmailConfirmation } =
          await signUpWithSupabase(config, email, password);
        setPassword("");
        if (newSession) {
          onSessionChanged(newSession);
          await onRequestSync(config, newSession);
          setInfoMsg("アカウントを作成し、クラウド同期を開始しました！");
        } else if (needsEmailConfirmation) {
          setInfoMsg(
            "確認メールを送信しました。メール内のリンクを開いて認証後、ログインしてください。"
          );
          setAuthTab("signin");
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "認証に失敗しました。");
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await signOutFromSupabase(config, session);
      onSessionChanged(null);
      setInfoMsg("ログアウトしました（この端末のローカルデータは残ります）。");
    } finally {
      setBusy(false);
    }
  };

  const handleResetConfig = async () => {
    setBusy(true);
    try {
      await clearSupabaseConfig();
      onSessionChanged(null);
      onConfigChanged(null);
      setUrlInput("");
      setKeyInput("");
      setShowConfigForm(true);
      setInfoMsg("Supabase 接続設定をクリアしました。");
    } finally {
      setBusy(false);
    }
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
              <Ionicons
                name={session ? "cloud-done" : "cloud-outline"}
                size={21}
                color={session ? theme.accentTeal : theme.accentBlue}
              />
              <View>
                <Text style={[styles.headerTitle, { color: theme.textPrimary }]}>
                  クラウド同期（Supabase）
                </Text>
                <Text style={[styles.headerSub, { color: theme.textMuted }]}>
                  PC・スマホで自分専用のアイデアリストを自動同期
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
            {Boolean(errorMsg) && (
              <View style={[styles.banner, { backgroundColor: theme.dangerSoft }]}>
                <Ionicons name="alert-circle" size={16} color={theme.danger} />
                <Text style={[styles.bannerText, { color: theme.danger }]}>
                  {errorMsg}
                </Text>
              </View>
            )}

            {Boolean(infoMsg) && (
              <View style={[styles.banner, { backgroundColor: theme.accentTealSoft }]}>
                <Ionicons name="checkmark-circle" size={16} color={theme.accentTeal} />
                <Text style={[styles.bannerText, { color: theme.accentTeal }]}>
                  {infoMsg}
                </Text>
              </View>
            )}

            {/* ログイン済みステータス */}
            {session && config && (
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
                  <Ionicons name="shield-checkmark" size={18} color={theme.accentTeal} />
                  <Text style={[styles.statusTitle, { color: theme.accentTeal }]}>
                    プライベート同期中（RLS保護）
                  </Text>
                </View>
                <Text style={[styles.statusEmail, { color: theme.textPrimary }]}>
                  {session.user.email}
                </Text>
                <Text style={[styles.statusMeta, { color: theme.textSecondary }]}>
                  最終同期: {lastSyncedAt ? formatIdeaTimestamp(lastSyncedAt) : "未実行"}
                </Text>

                <View style={styles.loggedActions}>
                  <Pressable
                    disabled={isSyncing || busy}
                    onPress={async () => {
                      setErrorMsg(null);
                      setInfoMsg(null);
                      try {
                        await onRequestSync();
                        setInfoMsg("クラウドと最新状態に同期しました。");
                      } catch (err) {
                        setErrorMsg(
                          err instanceof Error ? err.message : "同期に失敗しました。"
                        );
                      }
                    }}
                    style={[
                      styles.primaryBtn,
                      {
                        backgroundColor: theme.accentBlue,
                        opacity: isSyncing || busy ? 0.6 : 1,
                      },
                    ]}
                  >
                    {isSyncing ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Ionicons name="sync" size={16} color="#FFFFFF" />
                    )}
                    <Text style={styles.primaryBtnText}>
                      {isSyncing ? "同期中..." : "今すぐ同期"}
                    </Text>
                  </Pressable>

                  <Pressable
                    disabled={busy}
                    onPress={handleSignOut}
                    style={[
                      styles.secondaryBtn,
                      {
                        borderColor: theme.borderStrong,
                        backgroundColor: theme.bgSurface,
                      },
                    ]}
                  >
                    <Text style={[styles.secondaryBtnText, { color: theme.textSecondary }]}>
                      ログアウト
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}

            {/* 未ログイン時の認証フォーム */}
            {!session && config && !showConfigForm && (
              <View
                style={[
                  styles.sectionCard,
                  {
                    backgroundColor: theme.bgInput,
                    borderColor: theme.borderSubtle,
                  },
                ]}
              >
                <View
                  style={[
                    styles.tabRow,
                    { backgroundColor: theme.bgSurface, borderColor: theme.borderSubtle },
                  ]}
                >
                  <Pressable
                    onPress={() => setAuthTab("signin")}
                    style={[
                      styles.tabBtn,
                      authTab === "signin" && { backgroundColor: theme.accentBlue },
                    ]}
                  >
                    <Text
                      style={[
                        styles.tabText,
                        { color: authTab === "signin" ? "#FFFFFF" : theme.textSecondary },
                      ]}
                    >
                      ログイン
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setAuthTab("signup")}
                    style={[
                      styles.tabBtn,
                      authTab === "signup" && { backgroundColor: theme.accentBlue },
                    ]}
                  >
                    <Text
                      style={[
                        styles.tabText,
                        { color: authTab === "signup" ? "#FFFFFF" : theme.textSecondary },
                      ]}
                    >
                      新規登録
                    </Text>
                  </Pressable>
                </View>

                <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>
                  メールアドレス
                </Text>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="you@example.com"
                  placeholderTextColor={theme.textMuted}
                  autoCapitalize="none"
                  keyboardType="email-address"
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
                  パスワード（6文字以上）
                </Text>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="••••••••"
                  placeholderTextColor={theme.textMuted}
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

                <Pressable
                  disabled={busy}
                  onPress={handleAuthSubmit}
                  style={[
                    styles.primaryBtn,
                    {
                      backgroundColor: theme.accentBlue,
                      opacity: busy ? 0.6 : 1,
                      marginTop: 6,
                    },
                  ]}
                >
                  {busy ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Ionicons name="log-in-outline" size={17} color="#FFFFFF" />
                  )}
                  <Text style={styles.primaryBtnText}>
                    {authTab === "signin" ? "ログインして同期開始" : "アカウントを作成"}
                  </Text>
                </Pressable>
              </View>
            )}

            {/* Supabase 接続先設定 */}
            <View
              style={[
                styles.sectionCard,
                {
                  backgroundColor: theme.bgInput,
                  borderColor: theme.borderSubtle,
                },
              ]}
            >
              <Pressable
                onPress={() => setShowConfigForm((v) => !v)}
                style={styles.configHeaderRow}
              >
                <View style={styles.configHeaderLeft}>
                  <Ionicons name="server-outline" size={16} color={theme.accentBlue} />
                  <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>
                    Supabase 接続先設定
                  </Text>
                  {config && (
                    <Text style={[styles.configBadge, { color: theme.accentTeal }]}>
                      設定済み
                    </Text>
                  )}
                </View>
                <Ionicons
                  name={showConfigForm ? "chevron-up" : "chevron-down"}
                  size={16}
                  color={theme.textMuted}
                />
              </Pressable>

              {showConfigForm && (
                <View style={styles.configBody}>
                  <Text style={[styles.helperText, { color: theme.textMuted }]}>
                    Supabase プロジェクトの Project URL と Anon / Publishable Key を入力してください（初回に `supabase/schema.sql` を SQL Editor で実行しておきます）。
                  </Text>

                  <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>
                    Project URL
                  </Text>
                  <TextInput
                    value={urlInput}
                    onChangeText={setUrlInput}
                    placeholder="https://xxxxxxxx.supabase.co"
                    placeholderTextColor={theme.textMuted}
                    autoCapitalize="none"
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
                    Anon / Publishable Key
                  </Text>
                  <TextInput
                    value={keyInput}
                    onChangeText={setKeyInput}
                    placeholder="eyJhbGciOi..."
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

                  <View style={styles.configActions}>
                    {config && !config.fromEnv && (
                      <Pressable
                        disabled={busy}
                        onPress={handleResetConfig}
                        style={[
                          styles.secondaryBtn,
                          {
                            borderColor: theme.borderStrong,
                            backgroundColor: theme.bgSurface,
                          },
                        ]}
                      >
                        <Text
                          style={[styles.secondaryBtnText, { color: theme.danger }]}
                        >
                          クリア
                        </Text>
                      </Pressable>
                    )}
                    <Pressable
                      disabled={busy}
                      onPress={handleSaveConfig}
                      style={[
                        styles.primaryBtn,
                        { backgroundColor: theme.accentTeal },
                      ]}
                    >
                      <Text style={styles.primaryBtnText}>接続設定を保存</Text>
                    </Pressable>
                  </View>
                </View>
              )}
            </View>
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
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 11,
    borderRadius: 12,
  },
  bannerText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: "600",
    lineHeight: 18,
  },
  statusCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  statusTitle: {
    fontSize: 13,
    fontWeight: "800",
  },
  statusEmail: {
    fontSize: 15,
    fontWeight: "700",
  },
  statusMeta: {
    fontSize: 12,
  },
  loggedActions: {
    flexDirection: "row",
    gap: 8,
    marginTop: 8,
  },
  sectionCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  tabRow: {
    flexDirection: "row",
    borderRadius: 12,
    borderWidth: 1,
    padding: 3,
    gap: 4,
    marginBottom: 4,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 9,
    alignItems: "center",
  },
  tabText: {
    fontSize: 13,
    fontWeight: "700",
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
  configHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  configHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  sectionTitle: {
    fontSize: 13.5,
    fontWeight: "700",
  },
  configBadge: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  configBody: {
    gap: 8,
    marginTop: 6,
  },
  helperText: {
    fontSize: 12,
    lineHeight: 17.5,
  },
  configActions: {
    flexDirection: "row",
    gap: 8,
    marginTop: 4,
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
});
