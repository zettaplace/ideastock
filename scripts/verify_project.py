#!/usr/bin/env python3
"""
IdeaStock プロジェクト整合性検証スクリプト
Node.js がない環境でも、JSON設定・TypeScript相対インポート・括弧バランス・
プロンプト必須要件の網羅性を自動検証する。
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def check_json_configs() -> None:
    pkg = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
    app = json.loads((ROOT / "app.json").read_text(encoding="utf-8"))
    ts = json.loads((ROOT / "tsconfig.json").read_text(encoding="utf-8"))

    assert pkg["name"] == "idea-stock"
    for dep in (
        "expo",
        "react",
        "react-native",
        "@react-native-async-storage/async-storage",
        "expo-speech-recognition",
        "@expo/vector-icons",
        "react-native-safe-area-context",
    ):
        assert dep in pkg["dependencies"], f"Missing dependency: {dep}"

    android_perms = app["expo"]["android"]["permissions"]
    assert "android.permission.RECORD_AUDIO" in android_perms, "Missing RECORD_AUDIO permission"
    assert ts["compilerOptions"]["strict"] is True
    print("OK: package.json / app.json / tsconfig.json verified")


def check_imports_and_syntax() -> None:
    ts_files = [ROOT / "App.tsx", *sorted((ROOT / "src").rglob("*.ts")), *sorted((ROOT / "src").rglob("*.tsx"))]
    import_re = re.compile(r'import\s+\{([^}]+)\}\s+from\s+["\'](\.[^"\']+)["\']')
    any_import_re = re.compile(r'from\s+["\'](\.[^"\']+)["\']')

    checked = 0
    for path in ts_files:
        text = path.read_text(encoding="utf-8")
        checked += 1

        # 相対インポート先の実在チェック
        for rel in any_import_re.findall(text):
            base = (path.parent / rel).resolve()
            candidates = [
                base,
                base.with_suffix(".ts"),
                base.with_suffix(".tsx"),
                base / "index.ts",
                base / "index.tsx",
            ]
            assert any(c.is_file() for c in candidates), f"Broken import '{rel}' in {path}"

        # 名前付きインポートのシンボル存在チェック
        for symbols_block, rel in import_re.findall(text):
            base = (path.parent / rel).resolve()
            target_file = next(
                c
                for c in (
                    base,
                    base.with_suffix(".ts"),
                    base.with_suffix(".tsx"),
                    base / "index.ts",
                    base / "index.tsx",
                )
                if c.is_file()
            )
            target_text = target_file.read_text(encoding="utf-8")
            for raw_sym in symbols_block.split(","):
                sym = raw_sym.strip()
                if not sym:
                    continue
                sym = sym.split(" as ")[0].replace("type ", "").strip()
                export_pattern = rf"\bexport\s+(?:async\s+)?(?:function|const|let|var|class|interface|type|enum)\s+{re.escape(sym)}\b"
                assert re.search(export_pattern, target_text), (
                    f"Missing named export '{sym}' in {target_file} (imported by {path})"
                )

        # 括弧バランスチェック（URL内の // を誤削除しないよう行頭・空白後のコメントのみ除去）
        stripped = re.sub(r"(^|[\s;])//.*", r"\1", text, flags=re.MULTILINE)
        stripped = re.sub(r"/\*[\s\S]*?\*/", "", stripped)
        assert stripped.count("{") == stripped.count("}"), f"Unbalanced {{}} in {path}"
        assert stripped.count("(") == stripped.count(")"), f"Unbalanced () in {path}"
        assert stripped.count("[") == stripped.count("]"), f"Unbalanced [] in {path}"

    print(f"OK: {checked} TypeScript/TSX files imports, exports & bracket balance verified")


def check_requirements_coverage() -> None:
    prompt_code = (ROOT / "src/prompts/ideaParserPrompt.ts").read_text(encoding="utf-8")
    for kw in ("タイトル", "本文", "既存ラベル", "フィラー", "日本語", "suggested_labels", "removed_fillers"):
        assert kw in prompt_code, f"Prompt missing requirement keyword: {kw}"

    mock_code = (ROOT / "src/services/mockParser.ts").read_text(encoding="utf-8")
    assert "えーと" in mock_code and "あー" in mock_code, "Mock parser missing filler handling"

    env_example = (ROOT / ".env.example").read_text(encoding="utf-8")
    assert "EXPO_PUBLIC_GEMINI_API_KEY" in env_example
    assert "EXPO_PUBLIC_AI_MODE" in env_example
    print("OK: Prompt engineering, mock parser, and .env.example verified")


def main() -> None:
    check_json_configs()
    check_imports_and_syntax()
    check_requirements_coverage()
    print("ALL CHECKS PASSED")


if __name__ == "__main__":
    try:
        main()
    except AssertionError as exc:
        print(f"VERIFICATION FAILED: {exc}", file=sys.stderr)
        sys.exit(1)
