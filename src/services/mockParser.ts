/**
 * IdeaStock - Smart Local Japanese Mock Parser
 *
 * APIキー未設定のローカル環境でも、音声フィラー除去・タイトル要約・
 * 既存ラベル優先マッチング＆新規ラベル提案を高精度に体感できるモック実装。
 */

import { pickNextPastelColor } from "../theme/colors";
import { Label, LabelColorKey, ParsedIdeaCandidate, SuggestedLabel } from "../types/idea";

const FILLER_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: "えーと", regex: /(?:^|[\s、。,.])(えー+と|えっと|えー+っと)[、,\s]*/g },
  { label: "あー", regex: /(?:^|[\s、。,.])(あー+|ああー+)[、,\s]*/g },
  { label: "あのー", regex: /(?:^|[\s、。,.])(あのー+|あのね)[、,\s]*/g },
  { label: "うーん", regex: /(?:^|[\s、。,.])(うー+ん|うんと)[、,\s]*/g },
  { label: "そのー", regex: /(?:^|[\s、。,.])(そのー+)[、,\s]*/g },
  { label: "なんか", regex: /(?:^|[\s、。,.])(なんか)[、,\s]*/g },
  { label: "まあ", regex: /(?:^|[\s、。,.])(まあ|まぁ)[、,\s]*/g },
];

interface KeywordRule {
  label: string;
  color: LabelColorKey;
  keywords: string[];
}

const KEYWORD_RULES: KeywordRule[] = [
  {
    label: "アプリ開発",
    color: "sky",
    keywords: ["アプリ", "開発", "UI", "Android", "iOS", "機能", "ツール", "実装", "エンジニア", "コード"],
  },
  {
    label: "通勤",
    color: "indigo",
    keywords: ["通勤", "電車", "移動", "片手", "駅", "バス", "通学"],
  },
  {
    label: "ニュース",
    color: "teal",
    keywords: ["ニュース", "記事", "要約", "トレンド", "情報収集", "RSS"],
  },
  {
    label: "仕事効率化",
    color: "teal",
    keywords: ["仕事", "業務", "会議", "議事録", "タスク", "自動化", "Slack", "メール", "効率", "ワークフロー"],
  },
  {
    label: "暮らし・買い物",
    color: "mint",
    keywords: ["買い物", "スーパー", "冷蔵庫", "料理", "レシピ", "掃除", "家事", "暮らし", "日用品", "献立"],
  },
  {
    label: "読書・学び",
    color: "violet",
    keywords: ["本", "読書", "勉強", "英語", "学習", "資格", "メモ", "知識", "ポッドキャスト"],
  },
  {
    label: "健康・運動",
    color: "sage",
    keywords: ["運動", "筋トレ", "ランニング", "睡眠", "ストレッチ", "健康", "歩数", "ジム"],
  },
  {
    label: "旅行・お出かけ",
    color: "coral",
    keywords: ["旅行", "温泉", "カフェ", "ホテル", "観光", "週末", "お出かけ", "キャンプ"],
  },
  {
    label: "お金・投資",
    color: "amber",
    keywords: ["家計", "節約", "投資", "サブスク", "予算", "お金", "ポイント"],
  },
  {
    label: "発信・ブログ",
    color: "rose",
    keywords: ["ブログ", "SNS", "記事", "動画", "YouTube", "発信", "ネタ", "X", "note"],
  },
];

function cleanFillersAndDuplicates(raw: string): { cleaned: string; removedFillers: string[] } {
  let text = raw.trim().replace(/\s+/g, " ");
  const removed = new Set<string>();

  for (const rule of FILLER_PATTERNS) {
    if (rule.regex.test(text)) {
      removed.add(rule.label);
      text = text.replace(rule.regex, (match) => {
        if (match.startsWith("。")) return "。";
        if (match.startsWith("、")) return "、";
        return "";
      });
    }
  }

  // 連続する重複語句（例: 「アプリ、アプリが」→「アプリが」）を軽く整形
  text = text
    .replace(/([ぁ-んァ-ヶー一-龠A-Za-z0-9]{2,8})[、,\s]+\1/g, "$1")
    .replace(/^[、,\s]+/, "")
    .replace(/、{2,}/g, "、")
    .replace(/。{2,}/g, "。")
    .replace(/、。/g, "。")
    .trim();

  return { cleaned: text || raw.trim(), removedFillers: Array.from(removed) };
}

function extractTitleAndBody(cleaned: string): { title: string; body: string; leadCategory?: string } {
  let body = cleaned;
  let leadCategory: string | undefined;

  // 例: 「アプリ開発のアイデア。通勤中に片手で読めるニュース要約アプリがほしい」
  const leadMatch = cleaned.match(
    /^([^\s。、！？]{2,12})(?:のアイデア|について|のメモ|ネタ)(?:なんですけど|ですが|です)?[。、!\s]*(.+)$/
  );
  if (leadMatch && leadMatch[2].trim().length >= 6) {
    leadCategory = leadMatch[1].trim();
    body = leadMatch[2].trim();
  }

  // タイトル候補を作成（文末の「〜がほしい」「〜したい」を簡潔に整える）
  const firstSentence = body.split(/[。\n！？!?]/)[0].trim() || body;
  let title = firstSentence
    .replace(/^(通勤中に|移動中に|毎日|普段|最近|ふと|もし)\s*/u, "")
    .replace(/(がほしい|が欲しい|があったらいいな|があると便利|を作りたい|したいな|したい|と思う|と思って|かも)$/u, "")
    .replace(/[、,。]+$/, "")
    .trim();

  if (title.length < 4) {
    title = firstSentence;
  }
  if (title.length > 28) {
    title = `${title.slice(0, 27)}…`;
  }

  return { title, body, leadCategory };
}

export function runMockIdeaParser(
  rawInput: string,
  existingLabels: Label[]
): ParsedIdeaCandidate {
  const { cleaned, removedFillers } = cleanFillersAndDuplicates(rawInput);
  const { title, body, leadCategory } = extractTitleAndBody(cleaned);

  const normalizedExisting = new Map<string, Label>();
  for (const label of existingLabels) {
    normalizedExisting.set(label.name.toLowerCase(), label);
  }

  const picked = new Map<string, SuggestedLabel>();

  const tryAddLabel = (name: string, fallbackColor: LabelColorKey, reason: string) => {
    const trimmed = name.trim();
    if (!trimmed || picked.size >= 4) return;
    const key = trimmed.toLowerCase();
    if (picked.has(key)) return;

    const existing = normalizedExisting.get(key);
    if (existing) {
      picked.set(key, {
        name: existing.name,
        isExisting: true,
        matchedLabelId: existing.id,
        suggestedColorKey: existing.colorKey,
        reason,
      });
    } else {
      picked.set(key, {
        name: trimmed,
        isExisting: false,
        suggestedColorKey: fallbackColor,
        reason,
      });
    }
  };

  // 1. 既存ラベル名が入力テキストに直接含まれていれば最優先で再利用
  for (const label of existingLabels) {
    if (cleaned.toLowerCase().includes(label.name.toLowerCase())) {
      tryAddLabel(label.name, label.colorKey, "既存ラベルと直接一致");
    }
  }

  // 2. 冒頭カテゴリ宣言（「〇〇のアイデア」）を優先反映
  if (leadCategory) {
    tryAddLabel(
      leadCategory,
      pickNextPastelColor(existingLabels.length + picked.size),
      "冒頭のテーマ指定から抽出"
    );
  }

  // 3. キーワード辞書で既存ラベル優先＋新規ラベル候補を抽出
  for (const rule of KEYWORD_RULES) {
    const matchedKeyword = rule.keywords.find((kw) =>
      cleaned.toLowerCase().includes(kw.toLowerCase())
    );
    if (matchedKeyword) {
      // 既存ラベルに部分一致するものがあればそちらを優先
      const existingPartial = existingLabels.find(
        (l) =>
          l.name === rule.label ||
          l.name.includes(matchedKeyword) ||
          rule.label.includes(l.name)
      );
      if (existingPartial) {
        tryAddLabel(
          existingPartial.name,
          existingPartial.colorKey,
          `「${matchedKeyword}」から既存ラベルを再利用`
        );
      } else {
        tryAddLabel(rule.label, rule.color, `「${matchedKeyword}」に関連する新規ラベル`);
      }
    }
  }

  // 4. 何も一致しなかった場合のフォールバック
  if (picked.size === 0) {
    const fallbackExisting = existingLabels[0];
    if (fallbackExisting) {
      tryAddLabel(fallbackExisting.name, fallbackExisting.colorKey, "汎用アイデアとして提案");
    } else {
      tryAddLabel("ひらめき", "sky", "アイデアの基本カテゴリ");
    }
  }

  return {
    title,
    body,
    suggestedLabels: Array.from(picked.values()),
    removedFillers,
    rawInput,
    parserMode: "mock",
    modelName: "local-mock-parser",
  };
}
