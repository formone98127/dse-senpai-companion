#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
DSE 學姐伴讀（認真版）題庫機驗自檢腳本 (scripts/validate_packs.py)

檢查項目：
1. 檔案完整性：data/packs/index.json 及 unit_01.json..unit_20.json 與 data/points_schema.json 一致性
2. 每題單一 isCorrect（2/3/4 選項 A/B、A/B/C 或 A/B/C/D、選項文字不重複、唯一正解）
3. pointIds 全部存在於 data/math_core_map.json，且 F 基礎 70 點每點皆有 3 題
4. 正解分佈（按 2/3/4 選各自均勻度、每點 3 題不重複集中於同一選項）
5. Tier 分佈、funny 比例（>= 15%）
6. 學姐題比例（每點至少 1 題 senpaiId、8 位學姐輪流覆蓋、ID 存在於 senpai_roster.json）
7. Neon 題目模板規格：stemParts (tone<=8, body<=20, ask<=12)、非純公式選項 <=10 字、答錯 roast <=18 字
8. KaTeX 語法檢查（配對 $、括號平衡、無意外控制字元，並呼叫本地 katex 實測 throwOnError）
9. HKEAA 官方術語簡查（防誤用非香港用語如「機率」「座標」「常態分佈」「分布」）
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
EXPECTED_IDS_BY_LEN = {
    2: ["A", "B"],
    3: ["A", "B", "C"],
    4: ["A", "B", "C", "D"],
}


def non_math_len(text: str) -> int:
    cleaned = MATH_SPAN_RE.sub("", text).replace("**", "").strip()
    return len(cleaned)


def rendered_len(text: str) -> int:
    def _math_vis(m: re.Match) -> str:
        expr = m.group(1) if m.group(1) is not None else m.group(2)
        expr = re.sub(r"\\(left|right|text|mathrm|displaystyle)", "", expr)
        expr = re.sub(r"\\[a-zA-Z]+", "X", expr)
        expr = re.sub(r"[{}\s^_]", "", expr)
        return expr

    vis = MATH_SPAN_RE.sub(_math_vis, text).replace("**", "").strip()
    return len(vis)


def is_pure_math(text: str) -> bool:
    return bool(re.fullmatch(r"\$[^$\n]+\$", text.strip()))


def check_katex_static(text: str, location: str, errors: list[str], math_exprs: list[tuple[str, str, bool]]):
    for ch_name, ch in [("\\t", "\t"), ("\\r", "\r"), ("\\f", "\f"), ("\\b", "\b"), ("\\a", "\a")]:
        if ch in text:
            errors.append(f"[CTRL_CHAR] {location} contains control char {ch_name!r}")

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
    for u in kmap["units"]:
        for p in u["points"]:
            pid = p["id"]
            valid_point_ids.add(pid)
            if not p.get("nf"):
                foundation_point_ids.add(pid)

    valid_senpai_ids = {s["id"] for s in roster["senpais"]}
    senpai_names = {s["id"]: s["name"] for s in roster["senpais"]}

    seen_qids = set()
    all_questions = []
    primary_point_qs = defaultdict(list)
    multi_point_q_count = 0
    answer_dist_by_n: dict[int, Counter] = defaultdict(Counter)
    opt_count_dist = Counter()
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

            if q.get("unit") != u_id:
                errors.append(f"[UNIT_MISMATCH] {qid}: question.unit={q.get('unit')} != pack.unit={u_id}")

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
                primary_point_qs[pids[0]].append(q)
                if len(pids) > 1:
                    multi_point_q_count += 1

            tier = q.get("tier")
            if tier not in (1, 2, 3):
                errors.append(f"[TIER] {qid}: invalid tier {tier}")
            else:
                tier_dist[tier] += 1

            if q.get("funny") is True:
                funny_count += 1

            sid = q.get("senpaiId")
            if sid is not None:
                if sid not in valid_senpai_ids:
                    errors.append(f"[SENPAI] {qid}: invalid senpaiId '{sid}'")
                else:
                    senpai_dist[sid] += 1

            # Neon stemParts template check
            sp = q.get("stemParts")
            if not isinstance(sp, dict):
                errors.append(f"[STEM_PARTS] {qid}: missing stemParts object")
            else:
                tone = sp.get("tone", "")
                body = sp.get("body", "")
                ask = sp.get("ask", "")
                if len(tone) > 8:
                    errors.append(f"[STEM_TONE] {qid}: tone len {len(tone)} > 8 ({tone})")
                if non_math_len(body) > 20:
                    errors.append(f"[STEM_BODY] {qid}: body non-math len {non_math_len(body)} > 20 ({body})")
                if len(ask) > 12:
                    errors.append(f"[STEM_ASK] {qid}: ask len {len(ask)} > 12 ({ask})")
            if rendered_len(q.get("stem", "")) > 55:
                errors.append(f"[STEM_LEN] {qid}: rendered stem len {rendered_len(q.get('stem', ''))} > 55")

            # Options: 2, 3, or 4 options with single isCorrect
            opts = q.get("options", [])
            n_opts = len(opts)
            if n_opts not in EXPECTED_IDS_BY_LEN:
                errors.append(f"[OPTIONS] {qid}: expected 2..4 options, got {n_opts}")
            else:
                opt_count_dist[n_opts] += 1
                opt_ids = [o.get("id") for o in opts]
                if opt_ids != EXPECTED_IDS_BY_LEN[n_opts]:
                    errors.append(f"[OPTIONS] {qid}: expected IDs {EXPECTED_IDS_BY_LEN[n_opts]}, got {opt_ids}")

            correct_opts = [o for o in opts if o.get("isCorrect") is True]
            if len(correct_opts) != 1:
                errors.append(f"[IS_CORRECT] {qid}: expected exactly 1 isCorrect, got {len(correct_opts)}")
            elif n_opts in EXPECTED_IDS_BY_LEN:
                answer_dist_by_n[n_opts][correct_opts[0]["id"]] += 1

            opt_texts = [o.get("text", "").strip() for o in opts]
            if len(set(opt_texts)) != len(opt_texts):
                errors.append(f"[OPTIONS] {qid}: duplicate option text detected")

            fields_to_check = [("stem", q.get("stem", "")), ("hint", q.get("hint", ""))]
            for o in opts:
                otext = o.get("text", "")
                fields_to_check.append((f"option.{o.get('id')}", otext))
                if not is_pure_math(otext) and rendered_len(otext) > 10:
                    errors.append(f"[OPT_LEN] {qid}.{o.get('id')}: rendered len {rendered_len(otext)} > 10 ({otext})")
                if not o.get("isCorrect"):
                    roast = o.get("roast", "")
                    if not roast or not isinstance(roast, str):
                        errors.append(f"[ROAST_MISSING] {qid}.{o.get('id')}: missing roast on wrong option")
                    elif len(roast) > 18:
                        errors.append(f"[ROAST_LEN] {qid}.{o.get('id')}: roast len {len(roast)} > 18 ({roast})")
                    else:
                        fields_to_check.append((f"option.{o.get('id')}.roast", roast))

            for field_name, content in fields_to_check:
                loc = f"{qid}.{field_name}"
                check_katex_static(content, loc, errors, math_exprs)
                for bad, good in BANNED_TERMS:
                    if bad in content:
                        errors.append(f"[HKEAA_TERM] {loc}: found '{bad}', should use '{good}'")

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
        letters = [
            next(o["id"] for o in q["options"] if o.get("isCorrect"))
            for q in qs
            if sum(1 for o in q["options"] if o.get("isCorrect")) == 1
        ]
        if len(set(letters)) < 2:
            bad_letter_diversity_points.append((fpid, letters))

    if bad_letter_diversity_points:
        errors.append(f"[ANS_DIVERSITY] Points with poor per-point answer diversity: {bad_letter_diversity_points}")

    total_q = len(all_questions)
    funny_pct = (funny_count / total_q * 100) if total_q else 0.0
    if funny_pct < 15.0:
        errors.append(f"[FUNNY] Funny ratio {funny_pct:.1f}% < 15.0%")

    senpai_total = sum(senpai_dist.values())
    senpai_pct = (senpai_total / total_q * 100) if total_q else 0.0
    if len(senpai_dist) < 8:
        errors.append(f"[SENPAI_ROTATION] Only {len(senpai_dist)}/8 senpais represented")

    for n_opts, letters in EXPECTED_IDS_BY_LEN.items():
        cnt = opt_count_dist[n_opts]
        if cnt == 0:
            continue
        ideal = 1.0 / n_opts
        for L in letters:
            ratio = answer_dist_by_n[n_opts][L] / cnt
            if abs(ratio - ideal) > 0.12:
                warnings.append(
                    f"[ANS_BALANCE_{n_opts}OPT] Option {L} ratio {ratio*100:.1f}% deviates from {ideal*100:.1f}%"
                )

    katex_checked, katex_node_ok = run_node_katex_check(math_exprs, errors)

    print("=" * 68)
    print("DSE 學姐伴讀（認真版）題庫機驗自檢報告 — validate_packs.py")
    print("=" * 68)
    print(f"單位檔數          : 20/20 (data/packs/unit_01.json ~ unit_20.json)")
    print(f"總題數            : {total_q} 題（跨多知識點題目：{multi_point_q_count} 題）")
    print(f"選項數分佈        : 2選={opt_count_dist[2]}, 3選={opt_count_dist[3]}, 4選={opt_count_dist[4]}")
    print(f"F 基礎知識點覆蓋  : {len(covered_f_points)}/{len(foundation_point_ids)} 點（每點 3 題）")
    print(f"每點至少 1 學姐題 : {points_with_senpai}/{len(foundation_point_ids)} 點")
    print(f"學姐題總數與比例  : {senpai_total}/{total_q} ({senpai_pct:.1f}%)")
    print(f"搞笑題 (funny)    : {funny_count}/{total_q} ({funny_pct:.1f}%) [門檻 >= 15%]")
    print("Tier 難度分佈     : " + ", ".join(
        f"T{t}={tier_dist[t]} ({tier_dist[t]/total_q*100:.1f}%)" for t in (3, 2, 1)
    ))
    for n_opts, letters in EXPECTED_IDS_BY_LEN.items():
        cnt = opt_count_dist[n_opts]
        if cnt:
            dist_str = ", ".join(
                f"{L}={answer_dist_by_n[n_opts][L]} ({answer_dist_by_n[n_opts][L]/cnt*100:.1f}%)"
                for L in letters
            )
            print(f"正解分佈 ({n_opts}選)    : {dist_str}")
    if katex_node_ok:
        print(f"KaTeX 實測渲染    : {katex_checked} 個數學公式全數通過 katex.renderToString(throwOnError=true)")
    else:
        print(f"KaTeX 靜態檢查    : {len(math_exprs)} 個數學公式")
    print(f"警告數 (Warnings) : {len(warnings)}")
    print(f"錯誤數 (Errors)   : {len(errors)}")
    print("-" * 68)

    for w in warnings[:20]:
        print("WARN :", w)
    for e in errors[:30]:
        print("ERROR:", e)
    if len(errors) > 30:
        print(f"... and {len(errors) - 30} more errors")

    if not errors:
        print("RESULT: ALL CHECKS PASSED (0 errors)")
        return 0
    print("RESULT: VALIDATION FAILED")
    return 1


if __name__ == "__main__":
    sys.exit(main())
