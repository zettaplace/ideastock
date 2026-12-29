/**
 * IdeaStock - Initial Seed Data
 * 初回起動時に使い心地とラベル整理の見やすさをすぐ体感できるスターターデータ。
 */

import { Idea, Label } from "../types/idea";

const now = Date.now();
const hoursAgo = (h: number) => new Date(now - h * 60 * 60 * 1000).toISOString();

export const INITIAL_LABELS: Label[] = [
  {
    id: "lbl_appdev",
    name: "アプリ開発",
    colorKey: "sky",
    createdAt: hoursAgo(72),
    updatedAt: hoursAgo(72),
    syncStatus: "local",
    version: 1,
  },
  {
    id: "lbl_work",
    name: "仕事効率化",
    colorKey: "teal",
    createdAt: hoursAgo(72),
    updatedAt: hoursAgo(72),
    syncStatus: "local",
    version: 1,
  },
  {
    id: "lbl_commute",
    name: "通勤",
    colorKey: "indigo",
    createdAt: hoursAgo(72),
    updatedAt: hoursAgo(72),
    syncStatus: "local",
    version: 1,
  },
  {
    id: "lbl_life",
    name: "暮らし・買い物",
    colorKey: "mint",
    createdAt: hoursAgo(72),
    updatedAt: hoursAgo(72),
    syncStatus: "local",
    version: 1,
  },
  {
    id: "lbl_reading",
    name: "読書・学び",
    colorKey: "violet",
    createdAt: hoursAgo(72),
    updatedAt: hoursAgo(72),
    syncStatus: "local",
    version: 1,
  },
];

export const INITIAL_IDEAS: Idea[] = [
  {
    id: "idea_seed_1",
    title: "片手で読めるニュース要約アプリ",
    body: "通勤電車のつり革につかまりながら、親指スワイプだけで3行要約のニュースをサクッと読めるAndroidアプリ。読了記事は自動でタグ分けして週末に振り返れるようにしたい。",
    rawTranscript: "えーと、アプリ開発のアイデア。通勤中に片手で読めるニュース要約アプリがほしい。",
    labelIds: ["lbl_appdev", "lbl_commute"],
    source: "voice",
    isArchived: false,
    createdAt: hoursAgo(2),
    updatedAt: hoursAgo(2),
    syncStatus: "local",
    version: 1,
  },
  {
    id: "idea_seed_2",
    title: "会議終了1分後にAction Itemを自動整理するワークフロー",
    body: "オンライン会議のメモを箇条書きで貼り付けると、担当者・期限・ネクストアクションの3列テーブルに即整形してSlack投稿案を作ってくれるミニツール。",
    labelIds: ["lbl_work", "lbl_appdev"],
    source: "text",
    isArchived: false,
    createdAt: hoursAgo(9),
    updatedAt: hoursAgo(9),
    syncStatus: "local",
    version: 1,
  },
  {
    id: "idea_seed_3",
    title: "冷蔵庫の常備ストック切れを声で登録する買い物リスト",
    body: "料理中に「醤油がなくなりそう」と声でつぶやくだけで、スーパーの売り場カテゴリ別に買い物リストを自動分類してくれる仕組み。",
    labelIds: ["lbl_life"],
    source: "voice",
    isArchived: false,
    createdAt: hoursAgo(26),
    updatedAt: hoursAgo(26),
    syncStatus: "local",
    version: 1,
  },
  {
    id: "idea_seed_4",
    title: "読んだ本の「印象に残った1フレーズ」週次ダイジェスト",
    body: "読書メモを溜めるだけでなく、毎週日曜の朝に過去のハイライトからランダムで3つ通知してくれると知識が定着しやすそう。",
    labelIds: ["lbl_reading"],
    source: "text",
    isArchived: false,
    createdAt: hoursAgo(54),
    updatedAt: hoursAgo(54),
    syncStatus: "local",
    version: 1,
  },
];
