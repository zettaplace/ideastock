/**
 * IdeaStock - CSV Export Utility
 * Excel / Googleスプレッドシートでも文字化けしない UTF-8 (BOM付き) CSVを生成し、
 * Webでは即時ファイルダウンロード、Android/iOSではネイティブ共有シートで出力します。
 */

import { Platform, Share } from "react-native";
import { Idea, Label } from "../types/idea";

function escapeCsvCell(value: string): string {
  const normalized = value.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (/[",\n]/.test(normalized)) {
    return `"${normalized.replace(/"/g, '""')}"`;
  }
  return normalized;
}

function formatDateTimeForCsv(isoString: string): string {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return isoString;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function buildIdeasCsv(ideas: Idea[], labels: Label[]): string {
  const labelMap = new Map<string, string>();
  for (const label of labels) {
    labelMap.set(label.id, label.name);
  }

  const header = [
    "タイトル",
    "本文",
    "ラベル",
    "入力方法",
    "状態",
    "作成日時",
    "更新日時",
  ];

  const rows = ideas.map((idea) => {
    const labelNames = idea.labelIds
      .map((id) => labelMap.get(id))
      .filter((name): name is string => Boolean(name))
      .join(" / ");

    return [
      idea.title,
      idea.body,
      labelNames,
      idea.source === "voice" ? "音声" : "テキスト",
      idea.isArchived ? "アーカイブ" : "アクティブ",
      formatDateTimeForCsv(idea.createdAt),
      formatDateTimeForCsv(idea.updatedAt),
    ].map(escapeCsvCell);
  });

  const csvBody = [header.map(escapeCsvCell).join(","), ...rows.map((r) => r.join(","))].join(
    "\r\n"
  );
  // Excel互換のため UTF-8 BOM を先頭に付与
  return `\uFEFF${csvBody}`;
}

function makeExportFilename(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(
    now.getHours()
  )}${pad(now.getMinutes())}`;
  return `ideastock_${stamp}.csv`;
}

export interface CsvExportResult {
  count: number;
  filename: string;
  method: "download" | "share" | "empty";
}

export async function exportIdeasToCsv(
  ideas: Idea[],
  labels: Label[]
): Promise<CsvExportResult> {
  const filename = makeExportFilename();
  if (ideas.length === 0) {
    return { count: 0, filename, method: "empty" };
  }

  const csvContent = buildIdeasCsv(ideas, labels);

  if (Platform.OS === "web" && typeof document !== "undefined") {
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { count: ideas.length, filename, method: "download" };
  }

  await Share.share({
    title: filename,
    message: csvContent,
  });
  return { count: ideas.length, filename, method: "share" };
}
