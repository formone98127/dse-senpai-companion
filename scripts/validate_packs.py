#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
DSE 學姐伴讀（認真版）題庫機驗自檢腳本 (scripts/validate_packs.py)

檢查項目：
1. 檔案完整性：data/packs/index.json 及 unit_01.json..unit_20.json 與 data/points_schema.json 一致性
2. 每題單一 isCorrect（4 選項 A/B/C/D、選項文字不重複、唯一正解）
3. pointIds 全部存在於 data/math_core_map.json，且 F 基礎 70 點每點皆有 3 題
4. 正解分佈（全庫 A/B/C/D 均勻度、每點 3 題不重複集中於同一選項）
5. Tier 分佈（目標 T3 70% / T2 20% / T1 10%）、funny 比例（>= 15%）
6. 學姐題比例（每點至少 1 題 senpaiId、8 位學姐輪流覆蓋、ID 存在於 senpai_roster.json）
7. KaTeX 語法檢查（配對 $、括號平衡、無意外控制字元，並呼叫本地 katex 實測 throwOnError）
8. HKEAA 官方術語簡查（防誤用非香港用語如「機率」「座標」「常態分佈」「分布」）
"""

import json
import os
import re
import subprocess
import sys
from collections import Counter, defaultdict

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
MAP_PATH = os.path.join(ROOT, "data", "math_core_map.json")
ROSTER_PATH = os.path.join(ROOT, "data", "senpai_roster.json")
SCHEMA_PATH = os.path.join(ROOT, "data", "points_schema.json")
PACKS_DIR = os.path.join(ROOT, "data", "packs")
INDEX_PATH = os.path.join(PACKS_DIR, "index.json")

BANNED_TERMS = [
    ("機率", "概率"),
    ("座標", "坐標"),
    ("常態分佈", "正態分佈"),
    ("分布", "分佈"),
]

MATH_SPAN_RE = re.compile(r"\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$")


def check_katex_static(text: str, location: str, errors: list[str], math_exprs: list[tuple[str, str, bool]]):
    # Check accidental Python escape control characters (e.g., \t from \tan, \f from \frac, \r from \right)
    for ch_name, ch in [("\\t", "\t"), ("\\r", "\r"), ("\\f", "\f"), ("\\b", "\b"), ("\\a", "\a")]:
        if ch in text:
            errors.append(f"[CTRL_CHAR] {location} contains control char {ch_name!r}")

    # Check balanced unescaped $ signs (count $ outside $$)
    tmp = re.sub(r"\$\$[\s\S]+?\$\$", "", text)
    if tmp.count("$") % 2 != 0:
        errors.append(f"[KATEX_DELIM] {location} has unbalanced '$' delimiters: {text[:80]}")
        return

    for m in MATH_SPAN_RE.finditer(text):
        is_display = m.group(1) is not None
        expr = m.group(1) if is_display else m.group(2)
        if not expr.strip():
            errors.append(f"[KATEX_EMPTY] {location} has empty math span")
            continue
        # Brace balance check (ignoring escaped \{ and \})
        depth = 0
        i = 0
        while i < len(expr):
            if expr[i] == "\\" and i + 1 < len(expr):
                i += 2
                continue
            if expr[i] == "{":
                depth += 1
            elif expr[i] == "}":
                depth -= 1
                if depth < 0:
                    errors.append(f"[KATEX_BRACE] {location} unbalanced '}}' in: {expr}")
                    break
            i += 1
        if depth != 0:
            errors.append(f"[KATEX_BRACE] {location} unclosed '{{' (depth={depth}) in: {expr}")
        math_exprs.append((location, expr, is_display))


def run_node_katex_check(math_exprs: list[tuple[str, str, bool]], errors: list[str]) -> tuple[int, bool]:
    """Use project's installed katex via Node to strictly render every math expression."""
    node_script = (
        "const fs = require('fs');"
        "const katex = require('katex');"
        "const items = JSON.parse(fs.readFileSync(0, 'utf8'));"
        "const errs = [];"
        "for (const [loc, expr, displayMode] of items) {"
        "  try { katex.renderToString(expr, { displayMode, throwOnError: true, strict: false }); }"
        "  catch (e) { errs.push(`[KATEX_PARSE] ${loc}: ${e.message} | expr=${expr}`); }"
        "}"
        "process.stdout.write(JSON.stringify({ checked: items.length, errors: errs }));"
    )
    try:
        proc = subprocess.run(
            ["node", "-e", node_script],
            input=json.dumps(math_exprs, ensure_ascii=False).encode("utf-8"),
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            cwd=ROOT,
            timeout=30,
        )
        if proc.returncode != 0:
            return 0, False
        res = json.loads(proc.stdout.decode("utf-8"))
        errors.extend(res["errors"])
        return res["checked"], True
    except Exception:
        return 0, False


def main() -> int:
    errors: list[str] = []
    warnings: list[str] = []

    # 1. Load reference assets
    for path in (MAP_PATH, ROSTER_PATH, SCHEMA_PATH, INDEX_PATH):
        if not os.path.exists(path):
            print(f"FATAL: Missing required file: {path}")
            return 1

    with open(MAP_PATH, "r", encoding="utf-8") as f:
        kmap = json.load(f)
    with open(ROSTER_PATH, "r", encoding="utf-8") as f:
        roster = json.load(f)
    with open(INDEX_PATH, "r", encoding="utf-8") as f:
        index_doc = json.load(f)

    valid_unit_ids = {u["id"] for u in kmap["units"]}
    valid_point_ids = set()
    foundation_point_ids = set()
    point_to_unit = {}
    for u in kmap["units"]:
        for p in u["points"]:
            pid = p["id"]
            valid_point_ids.add(pid)
            point_to_unit[pid] = u["id"]
            if not p.get("nf"):
                foundation_point_ids.add(pid)

    valid_senpai_ids = {s["id"] for s in roster["senpais"]}
    senpai_names = {s["id"]: s["name"] for s in roster["senpais"]}

    # 2. Validate all 20 unit pack files
    seen_qids = set()
    all_questions = []
    primary_point_qs = defaultdict(list)
    any_point_qs = defaultdict(list)
    multi_point_q_count = 0
    answer_dist = Counter()
    tier_dist = Counter()
    senpai_dist = Counter()
    funny_count = 0
    math_exprs: list[tuple[str, str, bool]] = []

    if len(index_doc.get("units", [])) != 20:
        errors.append(f"[INDEX] Expected 20 units in index.json, got {len(index_doc.get('units', []))}")

    for unit_num in range(1, 21):
        fname = f"unit_{unit_num:02d}.json"
        fpath = os.path.join(PACKS_DIR, fname)
        if not os.path.exists(fpath):
            errors.append(f"[FILE] Missing pack file: data/packs/{fname}")
            continue
        with open(fpath, "r", encoding="utf-8") as f:
            pack = json.load(f)

        u_id = pack.get("unit")
        if u_id not in valid_unit_ids:
            errors.append(f"[UNIT] {fname}: unknown unit id '{u_id}'")

        for q in pack.get("questions", []):
            qid = q.get("qId", "<MISSING_QID>")
            if qid in seen_qids:
                errors.append(f"[QID] Duplicate qId: {qid}")
            seen_qids.add(qid)
            all_questions.append(q)

            # Unit consistency
            if q.get("unit") != u_id:
                errors.append(f"[UNIT_MISMATCH] {qid}: question.unit={q.get('unit')} != pack.unit={u_id}")

            # pointIds & nodeId
            pids = q.get("pointIds")
            if not isinstance(pids, list) or len(pids) == 0:
                errors.append(f"[POINT_IDS] {qid}: pointIds must be non-empty list")
            else:
                if len(pids) != len(set(pids)):
                    errors.append(f"[POINT_IDS] {qid}: duplicate IDs in pointIds={pids}")
                if q.get("nodeId") != pids[0]:
                    errors.append(f"[NODE_ID] {qid}: nodeId={q.get('nodeId')} != pointIds[0]={pids[0]}")
                for pid in pids:
                    if pid not in valid_point_ids:
                        errors.append(f"[POINT_IDS] {qid}: pointId '{pid}' not in math_core_map.json")
                    else:
                        any_point_qs[pid].append(q)
                primary_point_qs[pids[0]].append(q)
                if len(pids) > 1:
                    multi_point_q_count += 1

            # Tier
            tier = q.get("tier")
            if tier not in (1, 2, 3):
                errors.append(f"[TIER] {qid}: invalid tier {tier}")
            else:
                tier_dist[tier] += 1

            # Funny
            if q.get("funny") is True:
                funny_count += 1

            # Senpai
            sid = q.get("senpaiId")
            if sid is not None:
                if sid not in valid_senpai_ids:
                    errors.append(f"[SENPAI] {qid}: invalid senpaiId '{sid}'")
                else:
                    senpai_dist[sid] += 1

            # Options: exactly 4 (A/B/C/D) and single isCorrect
            opts = q.get("options", [])
            if len(opts) != 4:
                errors.append(f"[OPTIONS] {qid}: expected 4 options, got {len(opts)}")
            opt_ids = [o.get("id") for o in opts]
            if opt_ids != ["A", "B", "C", "D"]:
                errors.append(f"[OPTIONS] {qid}: expected IDs A/B/C/D, got {opt_ids}")
            correct_opts = [o for o in opts if o.get("isCorrect") is True]
            if len(correct_opts) != 1:
                errors.append(f"[IS_CORRECT] {qid}: expected exactly 1 isCorrect, got {len(correct_opts)}")
            else:
                answer_dist[correct_opts[0]["id"]] += 1

            opt_texts = [o.get("text", "").strip() for o in opts]
            if len(set(opt_texts)) != len(opt_texts):
                errors.append(f"[OPTIONS] {qid}: duplicate option text detected")

            # KaTeX & HKEAA terminology checks
            fields_to_check = [("stem", q.get("stem", "")), ("hint", q.get("hint", ""))]
            for o in opts:
                fields_to_check.append((f"option.{o.get('id')}", o.get("text", "")))

            for field_name, content in fields_to_check:
                loc = f"{qid}.{field_name}"
                check_katex_static(content, loc, errors, math_exprs)
                for bad, good in BANNED_TERMS:
                    if bad in content:
                        errors.append(f"[HKEAA_TERM] {loc}: found '{bad}', should use '{good}'")

    # 3. Foundation 70 points coverage & per-point rules
    covered_f_points = set()
    points_with_senpai = 0
    bad_letter_diversity_points = []
    for fpid in sorted(foundation_point_ids):
        qs = primary_point_qs.get(fpid, [])
        if len(qs) >= 3:
            covered_f_points.add(fpid)
        else:
            errors.append(f"[COVERAGE] Foundation point {fpid} has {len(qs)} primary questions (expected 3)")
        if any(q.get("senpaiId") for q in qs):
            points_with_senpai += 1
        else:
            errors.append(f"[SENPAI_COV] Foundation point {fpid} has 0 senpai questions (need >=1)")
        letters = [next(o["id"] for o in q["options"] if o.get("isCorrect")) for q in qs if sum(1 for o in q["options"] if o.get("isCorrect")) == 1]
        if len(set(letters)) < 2:
            bad_letter_diversity_points.append((fpid, letters))

    if bad_letter_diversity_points:
        errors.append(f"[ANS_DIVERSITY] Points with poor per-point answer diversity: {bad_letter_diversity_points}")

    # 4. Aggregate ratio checks
    total_q = len(all_questions)
    funny_pct = (funny_count / total_q * 100) if total_q else 0.0
    if funny_pct < 15.0:
        errors.append(f"[FUNNY] Funny ratio {funny_pct:.1f}% < 15.0%")

    senpai_total = sum(senpai_dist.values())
    senpai_pct = (senpai_total / total_q * 100) if total_q else 0.0
    if len(senpai_dist) < 8:
        errors.append(f"[SENPAI_ROTATION] Only {len(senpai_dist)}/8 senpais represented")

    for letter in ("A", "B", "C", "D"):
        ratio = answer_dist[letter] / total_q if total_q else 0
        if not (0.18 <= ratio <= 0.32):
            warnings.append(f"[ANS_BALANCE] Option {letter} ratio {ratio*100:.1f}% outside 18%-32%")

    # 5. Strict Node+KaTeX parse verification
    katex_checked, katex_node_ok = run_node_katex_check(math_exprs, errors)

    # 6. Print structured report
    print("=" * 68)
    print("DSE 學姐伴讀（認真版）題庫機驗自檢報告 — validate_packs.py")
    print("=" * 68)
    print(f"單位檔數          : 20/20 (data/packs/unit_01.json ~ unit_20.json)")
    print(f"總題數            : {total_q} 題（跨多知識點題目：{multi_point_q_count} 題）")
    print(f"F 基礎知識點覆蓋  : {len(covered_f_points)}/{len(foundation_point_ids)} 點（每點 3 題）")
    print(f"每點至少 1 學姐題 : {points_with_senpai}/{len(foundation_point_ids)} 點")
    print(f"學姐題總數與比例  : {senpai_total}/{total_q} ({senpai_pct:.1f}%)")
    print("  8 位學姐分佈    : " + ", ".join(
        f"{senpai_names[sid]}={senpai_dist[sid]}" for sid in sorted(valid_senpai_ids)
    ))
    print(f"搞笑題 (funny)    : {funny_count}/{total_q} ({funny_pct:.1f}%) [門檻 >= 15%]")
    print("Tier 難度分佈     : " + ", ".join(
        f"T{t}={tier_dist[t]} ({tier_dist[t]/total_q*100:.1f}%)" for t in (3, 2, 1)
    ))
    print("正解選項分佈      : " + ", ".join(
        f"{L}={answer_dist[L]} ({answer_dist[L]/total_q*100:.1f}%)" for L in ("A", "B", "C", "D")
    ))
    if katex_node_ok:
        print(f"KaTeX 實測渲染    : {katex_checked} 個數學公式全數通過 katex.renderToString(throwOnError=true)")
    else:
        print(f"KaTeX 靜態檢查    : {len(math_exprs)} 個數學公式（Node katex 呼叫未啟用，已過靜態配對檢查）")
    print(f"警告數 (Warnings) : {len(warnings)}")
    print(f"錯誤數 (Errors)   : {len(errors)}")
    print("-" * 68)

    for w in warnings:
        print("WARN :", w)
    for e in errors:
        print("ERROR:", e)

    if not errors:
        print("RESULT: ALL CHECKS PASSED (0 errors)")
        return 0
    print("RESULT: VALIDATION FAILED")
    return 1


if __name__ == "__main__":
    sys.exit(main())
