#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
i18n 全量审计脚本（长期机制组件，可重复使用）。

两大功能：
  A. UI 硬编码中文扫描
     - 扫描 src/**/*.ts(x)（排除 src/i18n/**：i18n 资源本身就是中文载体；排除 *.d.ts）
     - electron/ 不扫：main.ts 等内嵌中文 prompt 属模型侧产品内容（主进程无 UI）
     - FAIL 类（计入退出码）：JSX 文本节点中文、title/placeholder/aria-label/alt/label
       的字面量中文、toast/showToast/alert 调用中的字面量中文
     - INFO 类（仅报告，不计退出码）：其余字符串字面量中的中文（可能是模型提示词、
       协议值、内部日志等，需人工判断）
     - 白名单：console.* 行、注释行（// 与 /* */ 含 JSX {/* */}）、import 行、类型字段
  B. 键集一致性校验（10 处 pairwise）
     - translations.ts zh 块、en 块 + src/i18n/locales/ 8 个 JSON
     - 键集合 pairwise diff（以 zh 块为基准）+ 空值检测 + {xxx} 占位符一致性

用法：
  python scripts/i18n-audit.py                        # 终端报告
  python scripts/i18n-audit.py --json report.json     # 额外输出 JSON 报告
  python scripts/i18n-audit.py --baseline scripts/i18n-audit-baseline.json
        # 基线内的已知存量发现照常列出，但不计入退出码（存量收敛机制）

退出码：
  0 = 无基线外的 UI 硬编码（FAIL 类）且键集一致
  1 = 存在基线外 FAIL 类硬编码，或键集不一致/空值/占位符不一致

已知局限（启发式工具，人工复核为准）：
  - 注释识别为行级近似：跨行块注释按 /* 与 */ 计数翻转，字符串内出现 "/*" 可能误判
  - 多行字符串字面量（模板字符串跨行）只逐行判定
  - JSX 文本节点按「同一行 >中文<」识别，跨行 JSX 文本会落到 INFO 类
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from pathlib import Path
from typing import Dict, List, Optional, Set, Tuple

# ---------------------------------------------------------------------------
# 常量
# ---------------------------------------------------------------------------

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / "src"
I18N_DIR = SRC_DIR / "i18n"
GUIDE_DIR = SRC_DIR / "guide"
TRANSLATIONS_TS = I18N_DIR / "translations.ts"
LOCALES_DIR = I18N_DIR / "locales"
LOCALE_LANGS = ["de", "es", "fr", "ja", "ko", "pt", "ru", "zh-Hant"]

# src/guide/ 为「软件内使用指南」的多语言内容数据（结构化翻译数据，非 UI 短文案）：
# 每语言一个 guideContent.<lang>.ts，随软件语言整文件切换、由 GuideView 懒加载，
# 其中 zh 版按同步约定与根目录《使用说明.md》镜像（md 为权威源）。这类文件不是
# 待 i18n 化的 UI 硬编码，故整目录排除。GuideView.tsx 已完成 i18n 化（标题/正文/
# 搜索关键词/弹窗文案全部来自 src/guide/ 内容文件），不再豁免、纳入正常审计。
EXCLUDED_FILES: set = set()

# CJK 统一表意文字（含扩展 A 区；不含日文假名/谚文——纯假名文本不视为「硬编码中文」，
# 但日文 UI 文案通常夹杂汉字，仍会被命中，符合预期）
CJK_RE = re.compile(r"[\u3400-\u4dbf\u4e00-\u9fff]")

# FAIL 类：JSX 属性字面量（含对象字面量 label: '...'，RangeField presets 等场景）
PROP_RE = re.compile(
    r"\b(?:title|placeholder|aria-label|alt|label)\"?\s*[=:]\s*([\"'])(?:(?!\1).)*[\u3400-\u4dbf\u4e00-\u9fff]"
)
# FAIL 类：toast / alert 首参字面量
TOAST_RE = re.compile(
    r"\b(?:showToast|toast|alert)\s*\(\s*[`'\"](?:(?!`|'|\").)*[\u3400-\u4dbf\u4e00-\u9fff]"
)
# FAIL 类：JSX 文本节点 >中文<
JSX_TEXT_RE = re.compile(r">\s*[^<>{}]*[\u3400-\u4dbf\u4e00-\u9fff][^<>{}]*<")
# INFO 类：其余字符串字面量
STRING_LIT_RE = re.compile(r"([`'\"])(?:(?!\1).)*[\u3400-\u4dbf\u4e00-\u9fff](?:(?!\1).)*\1")
# 白名单：console 行 / import 行
CONSOLE_RE = re.compile(r"\bconsole\.(?:log|warn|error|info|debug)\b")
IMPORT_RE = re.compile(r"^\s*(?:import|export)\b")

# 占位符 {xxx}
PLACEHOLDER_RE = re.compile(r"\{([a-zA-Z_][a-zA-Z0-9_]*)\}")


# ---------------------------------------------------------------------------
# A. UI 硬编码扫描
# ---------------------------------------------------------------------------

def strip_comments_line(line: str, in_block_comment: bool) -> Tuple[str, bool]:
    """行级注释剥离（近似）：返回 (去注释后的代码文本, 新的块注释状态)。

    规则：
      - 进入时已在块注释中：找到 '*/' 则恢复，其后内容继续判定；找不到整行视为注释
      - '//' 之后的内容整段砍掉（不识别字符串内的 '//'——URL 误砍只可能漏报不误报，
        对审计工具而言「宁漏报不误报」是正确取舍）
      - '/*' 开启块注释（同样不识别字符串内的 '/*'）
    """
    code = line
    if in_block_comment:
        end = code.find("*/")
        if end == -1:
            return "", True
        code = code[end + 2:]
        in_block_comment = False
    # 行注释：'//' 之后全部砍掉
    idx = code.find("//")
    if idx != -1:
        code = code[:idx]
    # 块注释开启（同一行内 '*/' 已在上方处理过的情况除外）
    while True:
        start = code.find("/*")
        if start == -1:
            break
        end = code.find("*/", start + 2)
        if end == -1:
            code = code[:start]
            in_block_comment = True
            break
        code = code[:start] + code[end + 2:]
    return code, in_block_comment


def iter_source_files() -> List[Path]:
    """收集待扫描文件：src/**/*.ts|tsx，排除 src/i18n/**、src/guide/**、*.d.ts 与 EXCLUDED_FILES。"""
    files: List[Path] = []
    for p in sorted(SRC_DIR.rglob("*")):
        if not p.is_file():
            continue
        if p.suffix not in (".ts", ".tsx"):
            continue
        if I18N_DIR in p.parents:
            continue
        if GUIDE_DIR in p.parents:
            continue
        if p.name.endswith(".d.ts"):
            continue
        if p.relative_to(ROOT).as_posix() in EXCLUDED_FILES:
            continue
        files.append(p)
    return files


def scan_hardcodes() -> List[Dict[str, object]]:
    """扫描全部源码文件，返回发现列表（category: fail-xxx / info-string）。"""
    findings: List[Dict[str, object]] = []
    for path in iter_source_files():
        rel = path.relative_to(ROOT).as_posix()
        try:
            lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
        except OSError as e:  # 文件读取失败：记录为 INFO，不中断审计
            findings.append({"file": rel, "line": 0, "category": "info-error", "text": f"读取失败: {e}"})
            continue
        in_block = False
        for lineno, raw in enumerate(lines, start=1):
            stripped = raw.strip()
            if not stripped:
                continue
            code, in_block = strip_comments_line(raw, in_block)
            code_stripped = code.strip()
            if not code_stripped:
                continue
            if not CJK_RE.search(code):
                continue
            if CONSOLE_RE.search(code_stripped):
                continue  # 白名单：console.*
            if IMPORT_RE.match(code_stripped):
                continue  # 白名单：import / export 行（含 from '路径'）

            text = code_stripped
            if TOAST_RE.search(text):
                category = "fail-toast"
            elif PROP_RE.search(text):
                category = "fail-prop"
            elif JSX_TEXT_RE.search(text):
                category = "fail-jsx"
            else:
                category = "info-string"
            findings.append({"file": rel, "line": lineno, "category": category, "text": text[:200]})
    return findings


def finding_key(f: Dict[str, object]) -> str:
    """基线键：文件 + 类别 + 归一化行文本（容忍行号漂移）。"""
    text = re.sub(r"\s+", " ", str(f.get("text", ""))).strip()
    return f"{f.get('file','')}|{f.get('category','')}|{text}"


# ---------------------------------------------------------------------------
# B. 键集一致性
# ---------------------------------------------------------------------------

def parse_translations_block(text: str, block_name: str) -> Tuple[Dict[str, str], Optional[str]]:
    """从 translations.ts 中解析指定语言块的键值。

    定位方式：块名后跟 ': {'，块体止于第一个 2 空格缩进的收口行（`  },`）——
    en 块之后还有 fr/de/… 字典映射行（`fr: frDict as Dict,`），若按「下一个语言块」
    探测会把这些行误并入块体（历史上把 'zh-Hant': zhHantDict 误判成一个键）。

    值解析支持跨行：键行以 ':' 结尾（值在下一行）时向后拼接，直到行尾出现 ','。
    非字符串值（如 frDict 标识符）不是 i18n 条目，跳过。
    返回 (键值表, 错误信息)。
    """
    start_marker = re.compile(r"(?:^|\n)\s*" + block_name + r"\s*:\s*\{")
    m = start_marker.search(text)
    if not m:
        return {}, f"translations.ts 中未找到 {block_name} 块"
    body_start = m.end()
    closer = re.compile(r"^\s{2}\},?\s*$", re.MULTILINE)
    cm = closer.search(text, body_start)
    body_end = cm.start() if cm else len(text)
    body = text[body_start:body_end]

    kv: Dict[str, str] = {}
    key_re = re.compile(r"^\s*['\"](.+?)['\"]\s*:\s*(.*)$")
    lines = body.splitlines()
    i = 0
    while i < len(lines):
        km = key_re.match(lines[i])
        if not km:
            i += 1
            continue
        key, raw_val = km.group(1), km.group(2).strip()

        def _complete_quoted(s: str) -> bool:
            """值已是完整的引号包裹字符串（允许尾逗号/尾花括号）。"""
            core = s.rstrip(",}").strip()
            return len(core) >= 2 and core[0] in "'\"" and core[-1] == core[0]

        # 跨行值：行以 ':' 结尾（值在后续行）→ 向后拼接直到出现结尾逗号
        joined = False
        while raw_val == "" or not (_complete_quoted(raw_val) or raw_val.endswith("}")):
            if i + 1 >= len(lines):
                break
            i += 1
            raw_val = (raw_val + " " + lines[i].strip()).strip()
            joined = True
        if raw_val.endswith(","):
            raw_val = raw_val[:-1].strip()
        if len(raw_val) >= 2 and raw_val[0] in "'\"" and raw_val[-1] == raw_val[0]:
            raw_val = raw_val[1:-1]
        elif raw_val:
            # 值不是引号包裹的字符串（如 frDict as Dict）→ 非 i18n 条目，跳过
            if not joined and raw_val:
                i += 1
                continue
        kv[key] = raw_val
        i += 1
    return kv, None


def parse_locale_json(lang: str) -> Tuple[Dict[str, str], Optional[str]]:
    p = LOCALES_DIR / f"{lang}.json"
    try:
        data = json.loads(p.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as e:
        return {}, f"{p.name} 解析失败: {e}"
    if not isinstance(data, dict):
        return {}, f"{p.name} 顶层不是对象"
    return {str(k): "" if v is None else str(v) for k, v in data.items()}, None


def check_key_consistency() -> Tuple[List[str], int]:
    """10 处键集 pairwise 校验。返回 (问题列表, 参与比较的键总数)。"""
    problems: List[str] = []
    text = TRANSLATIONS_TS.read_text(encoding="utf-8")
    sources: Dict[str, Dict[str, str]] = {}
    for name in ("zh", "en"):
        kv, err = parse_translations_block(text, name)
        if err:
            problems.append(err)
        sources[f"translations.ts#{name}"] = kv
    for lang in LOCALE_LANGS:
        kv, err = parse_locale_json(lang)
        if err:
            problems.append(err)
        sources[f"locales/{lang}.json"] = kv

    base_name = "translations.ts#zh"
    base = sources.get(base_name, {})
    if not base:
        problems.append(f"基准块 {base_name} 为空，无法做 pairwise 比较")
        return problems, 0

    for name, kv in sources.items():
        if name == base_name:
            # 空值检测对基准块同样执行
            for k in sorted(kv):
                if kv[k] == "":
                    problems.append(f"[空值] {base_name}: {k}")
            continue
        missing = sorted(set(base) - set(kv))
        extra = sorted(set(kv) - set(base))
        for k in missing:
            problems.append(f"[缺键] {name} 缺少 {base_name} 的键: {k}")
        for k in extra:
            problems.append(f"[多键] {name} 多出 {base_name} 没有的键: {k}")
        for k in sorted(kv):
            if kv[k] == "":
                problems.append(f"[空值] {name}: {k}")
        # 占位符一致性：以 zh 块的占位符集合为准
        for k in sorted(set(base) & set(kv)):
            ph_base = set(PLACEHOLDER_RE.findall(base[k]))
            ph_cur = set(PLACEHOLDER_RE.findall(kv[k]))
            if ph_base != ph_cur:
                problems.append(
                    f"[占位符] {name}: {k} 占位符不一致（zh={sorted(ph_base)}, 当前={sorted(ph_cur)}）"
                )
    return problems, len(base)


# ---------------------------------------------------------------------------
# 报告与入口
# ---------------------------------------------------------------------------

def load_baseline(path: Path) -> Set[str]:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data, dict) and isinstance(data.get("findings"), list):
            return set(data["findings"])
        if isinstance(data, list):
            return set(data)
    except (OSError, json.JSONDecodeError):
        pass
    return set()


def main() -> int:
    ap = argparse.ArgumentParser(description="i18n 全量审计：UI 硬编码 + 键集一致性")
    ap.add_argument("--json", metavar="PATH", help="额外输出 JSON 报告到指定路径")
    ap.add_argument("--baseline", metavar="PATH", help="已知存量基线（基线内发现不计入退出码）")
    args = ap.parse_args()

    findings = scan_hardcodes()
    key_problems, key_total = check_key_consistency()

    baseline: Set[str] = set()
    if args.baseline:
        baseline = load_baseline(Path(args.baseline))

    fail_findings = [f for f in findings if str(f["category"]).startswith("fail-")]
    info_findings = [f for f in findings if not str(f["category"]).startswith("fail-")]
    new_fails = [f for f in fail_findings if finding_key(f) not in baseline]
    baselined_fails = [f for f in fail_findings if finding_key(f) in baseline]

    # ---- 终端报告 ----
    print("=" * 72)
    print("i18n 审计报告（scripts/i18n-audit.py）")
    print("=" * 72)
    print(f"扫描范围 : src/**/*.ts(x)（排除 src/i18n/** 与 *.d.ts；electron/ 不扫）")
    print(f"文件数   : {len(iter_source_files())}")
    print(f"键集基准 : translations.ts#zh（{key_total} 键）× 10 处 pairwise")
    print("")

    print("—— A. UI 硬编码中文 ——")
    print(f"FAIL 类（计入退出码）: {len(fail_findings)} 处（其中基线内存量 {len(baselined_fails)} 处、基线外新增 {len(new_fails)} 处）")
    for f in fail_findings:
        mark = "基线存量" if finding_key(f) in baseline else "★新增"
        print(f"  [{mark}][{f['category']}] {f['file']}:{f['line']}  {f['text']}")
    print(f"INFO 类（仅提示，不计退出码）: {len(info_findings)} 处")
    for f in info_findings:
        print(f"  [{f['category']}] {f['file']}:{f['line']}  {f['text']}")
    print("")

    print("—— B. 键集一致性（zh 块基准 pairwise）——")
    if key_problems:
        for p in key_problems:
            print(f"  ✗ {p}")
    else:
        print(f"  ✓ 10 处键集完全一致（{key_total} 键），无空值、占位符全部对齐")
    print("")

    ok = (len(new_fails) == 0) and (len(key_problems) == 0)
    print("=" * 72)
    if ok:
        print(f"结论：PASS（退出码 0）——基线外 UI 硬编码 0 处，键集一致")
    else:
        print(f"结论：FAIL（退出码 1）——基线外 UI 硬编码 {len(new_fails)} 处，键集问题 {len(key_problems)} 项")
    print("=" * 72)

    if args.json:
        report = {
            "summary": {
                "files_scanned": len(iter_source_files()),
                "key_total": key_total,
                "fail_total": len(fail_findings),
                "fail_new": len(new_fails),
                "fail_baselined": len(baselined_fails),
                "info_total": len(info_findings),
                "key_problems": len(key_problems),
                "pass": ok,
            },
            "fail_findings": fail_findings,
            "info_findings": info_findings,
            "key_problems": key_problems,
        }
        Path(args.json).write_text(
            json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        print(f"JSON 报告已写入: {args.json}")

    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
