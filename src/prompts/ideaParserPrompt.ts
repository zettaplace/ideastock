/**
 * IdeaStock - Prompt Engineering & Structured Output Schema
 *
 * 音声認識テキスト・素早いメモから「タイトル」「整形済み本文」「推奨ラベル」を
 * 高精度な日本語JSONとして抽出するためのプロンプト構築モジュール。
 */

import { Label } from "../types/idea";

export const IDEA_PARSER_SYSTEM_INSTRUCTION = `あなたは、個人のひらめきを素早く構造化して整理する優秀な日本語アイデア編集アシスタント「IdeaStock AI」です。
ユーザーが音声入力やメモで残した自然な発話を受け取り、あとで見返したときに一目で内容がわかる「タイトル」「本文」「推奨ラベル」を日本語の構造化JSONとして出力します。

## 厳守すべきルール
1. **出力言語・形式**:
   - 必ず定義されたJSONスキーマに厳密に従い、すべてのテキストを自然な**日本語**で出力すること。
2. **音声フィラー・重複表現の自然な整形**:
   - 「えーと」「えっと」「あー」「あのー」「うーん」「なんか」「そのー」「まあ」「こう」などのフィラーや、言い直し・不要な重複表現は自然に除去すること。
   - 元のアイデアの意図・固有名詞・ニュアンス・具体的なアイデア要素は絶対に削ったり勝手に創作したりしないこと。
   - 除去したフィラー語句は \`removed_fillers\` 配列に記録すること（なければ空配列）。
3. **タイトル（\`title\`）の生成**:
   - 一覧カードでパッと見て内容が想起できる簡潔で魅力的な要約タイトル（目安: 10〜28文字）にすること。
   - 「〜のアイデア」「メモ」など冗長な接尾語は可能な限り省き、アイデアの核心を名詞句や体言止めで表現すること。
   - 例: 「アプリ開発のアイデア。通勤中に片手で読めるニュース要約アプリがほしい」→ タイトル: 「片手で読めるニュース要約アプリ」
4. **本文（\`body\`）の整形**:
   - 話し言葉の乱れを整え、読みやすい自然な日本語の文章（必要に応じて句読点や簡潔な改行を補う）にすること。
   - 冒頭の単なるカテゴリ宣言（「アプリ開発のアイデア。」など）がラベルへ吸収でき、本文に本質的な詳細がある場合はすっきり整えること。
5. **既存ラベルの優先再利用（\`suggested_labels\`）**:
   - コンテキストとして渡される「既存ラベル一覧」を必ず確認し、意味的に合致するものは**表記を完全一致させて優先的に再利用**すること（\`is_existing: true\`）。
   - 既存ラベルだけではアイデアの重要な切り口を表せない場合のみ、簡潔で再利用しやすい新規ラベル（2〜8文字の名詞、\`is_existing: false\`）を提案すること。
   - 推奨ラベルは合計 **1〜4個**（多すぎず、検索しやすい粒度）に絞ること。
   - 推奨カラー（\`suggested_color\`）はラベルの雰囲気に合うパステル色キーを選ぶこと。
`;

export const IDEA_PARSER_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    title: {
      type: "STRING",
      description: "一覧でパッと内容がわかる簡潔な日本語タイトル（10〜28文字目安）",
    },
    body: {
      type: "STRING",
      description: "フィラーや重複を取り除き、元の意図を保って自然に整形した日本語の本文",
    },
    removed_fillers: {
      type: "ARRAY",
      description: "整形時に除去したフィラー語句のリスト（例: えーと、あー）",
      items: { type: "STRING" },
    },
    suggested_labels: {
      type: "ARRAY",
      description: "推奨ラベル（1〜4個）。既存ラベルを優先的に再利用すること",
      items: {
        type: "OBJECT",
        properties: {
          name: {
            type: "STRING",
            description: "ラベル名（既存ラベルを再利用する場合は完全一致させる）",
          },
          is_existing: {
            type: "BOOLEAN",
            description: "渡された既存ラベル一覧に含まれる場合はtrue、新規提案はfalse",
          },
          suggested_color: {
            type: "STRING",
            enum: ["sky", "teal", "indigo", "mint", "amber", "rose", "violet", "coral", "sage", "slate"],
            description: "新規ラベル向けの推奨パステルカラーキー",
          },
          reason: {
            type: "STRING",
            description: "このラベルを選んだ簡潔な理由（15〜30文字）",
          },
        },
        required: ["name", "is_existing", "suggested_color"],
      },
    },
  },
  required: ["title", "body", "removed_fillers", "suggested_labels"],
} as const;

export function buildIdeaParserUserPrompt(
  rawInput: string,
  existingLabels: Label[],
  source: "voice" | "text"
): string {
  const existingLabelNames = existingLabels.map((l) => l.name);
  const labelContext =
    existingLabelNames.length > 0
      ? existingLabelNames.map((name) => `- ${name}`).join("\n")
      : "（まだ作成されたラベルはありません。適切な新規ラベルを提案してください）";

  const sourceHint =
    source === "voice"
      ? "音声認識（文字起こし）による入力です。口語フィラー・言い淀み・句読点不足を丁寧に整えてください。"
      : "テキストメモによる入力です。箇条書きやメモの要点を活かしつつ、見返しやすいタイトルと本文に整えてください。";

  return [
    "以下のユーザー入力を解析し、構造化JSONで返してください。",
    "",
    `## 入力ソース`,
    sourceHint,
    "",
    "## ユーザーがすでに作成・使用している既存ラベル一覧（優先的に再利用すること）",
    labelContext,
    "",
    "## ユーザーの生入力",
    rawInput.trim(),
  ].join("\n");
}
