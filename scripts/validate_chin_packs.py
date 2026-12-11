#!/usr/bin/env python3
"""中文科題庫機驗：
1. schema 欄位、單一正解、選項數、字數紅線、香港官方術語檢核
2. 引文與 EDB 官方原文逐字比對（scripts/reference_texts）
3. 五級漸進難度（tier 0..4）檢查：每級至少 10 題、L0 難度一致、order/tier 由細到大遞進、每級小 Boss 3–5 題
用法：python scripts/validate_chin_packs.py
"""
import json, sys, glob, os
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PACK_DIR = os.path.join(ROOT, 'data', 'chin_packs')
REF_DIR = os.path.join(ROOT, 'scripts', 'reference_texts')

ALLOWED_PAPERS = {'P1A', 'P1B', 'P2A', 'P2B'}
ALLOWED_TIERS = (0, 1, 2, 3, 4)
MIN_QUESTIONS_PER_TIER = 10
MIN_BOSS_PER_TIER = 3
MAX_BOSS_PER_TIER = 5
# 香港官方術語檢核：出現台灣／內地慣用詞即 Error
BANNED_TERMS = ['譬喻', '轉化', '映襯', '此致敬禮', '贅述', '矯治']

errors = []
warnings = []
packs = sorted(glob.glob(os.path.join(PACK_DIR, 'unit_*.json')))
if not packs:
    errors.append('data/chin_packs 內完全冇 unit_*.json')

global_tier_counts = Counter()
global_boss_counts = Counter()
tier_expected_secs = {t: [] for t in ALLOWED_TIERS}
tier_option_counts = {t: [] for t in ALLOWED_TIERS}

for path in packs:
    with open(path, encoding='utf-8') as f:
        pack = json.load(f)
    name = os.path.basename(path)
    # 頂層欄位
    if pack.get('schemaVersion') != '2.0.0':
        errors.append(f'{name}: schemaVersion 必須 2.0.0')
    if pack.get('subject') != 'CHIN_CORE':
        errors.append(f'{name}: subject 必須 CHIN_CORE')
    if pack.get('paperScope') not in ALLOWED_PAPERS:
        errors.append(f'{name}: paperScope 必須係 {" / ".join(sorted(ALLOWED_PAPERS))}')
    qmeta = pack.get('passageMeta')
    if pack.get('paperScope') == 'P1A' and not qmeta:
        errors.append(f'{name}: P1A 單位必須有 passageMeta')

    ref_cache = {}
    def ref_text(pid):
        if pid not in ref_cache:
            p = os.path.join(REF_DIR, f'{pid}.txt')
            ref_cache[pid] = open(p, encoding='utf-8').read() if os.path.exists(p) else None
        return ref_cache[pid]

    seen_qids = set()
    seen_orders = set()
    prev_order = 0
    prev_tier = -1

    for q in pack.get('questions', []):
        qid = q.get('qId', '?')
        tag = f'{name}:{qid}'
        if qid in seen_qids:
            errors.append(f'{tag}: qId 重複')
        seen_qids.add(qid)

        # tier & order 檢核
        tier = q.get('tier')
        order = q.get('order')
        if not isinstance(tier, int) or isinstance(tier, bool) or tier not in ALLOWED_TIERS:
            errors.append(f'{tag}: tier 必須係 0..4 整數（而家 {tier!r}）')
        else:
            global_tier_counts[tier] += 1
            if q.get('isBoss') is True:
                global_boss_counts[tier] += 1
            if tier < prev_tier:
                errors.append(f'{tag}: tier 未由細到大遞進（前題 L{prev_tier} → 今題 L{tier}）')
            prev_tier = tier

        if not isinstance(order, int) or isinstance(order, bool) or order <= 0:
            errors.append(f'{tag}: order 必須係正整數（而家 {order!r}）')
        else:
            if order in seen_orders:
                errors.append(f'{tag}: order {order} 重複')
            if order <= prev_order:
                errors.append(f'{tag}: order 必須嚴格遞增（前題 {prev_order} → 今題 {order}）')
            seen_orders.add(order)
            prev_order = order

        # 引文：去 == 標記後必須逐字出現喺官方原文
        exc = q.get('excerpt')
        if exc is not None:
            if exc.get('isOriginalText'):
                plain = exc['text'].replace('==', '')
                ref = ref_text(q.get('passageId', ''))
                if ref is None:
                    errors.append(f'{tag}: passageId {q.get("passageId")} 冇官方原文比對檔（scripts/reference_texts）')
                elif plain not in ref:
                    errors.append(f'{tag}: 引文唔喺官方原文入面（逐字比對失敗）—「{plain[:24]}…」')
            if len(exc['text'].replace('==', '')) > 60:
                errors.append(f'{tag}: excerpt 超過 60 字紅線')

        # stemParts
        sp = q.get('stemParts')
        if sp:
            if len(sp.get('tone', '')) > 8:
                errors.append(f'{tag}: stemParts.tone > 8 字')
            if len(sp.get('body', '')) > 26:
                errors.append(f'{tag}: stemParts.body > 26 字')
            if len(sp.get('ask', '')) > 14:
                errors.append(f'{tag}: stemParts.ask > 14 字')

        # 選項
        opts = q.get('options', [])
        if not (2 <= len(opts) <= 4):
            errors.append(f'{tag}: 選項數必須 2–4')
        n_correct = sum(1 for o in opts if o.get('isCorrect'))
        if n_correct != 1:
            errors.append(f'{tag}: 必須恰好一個正解（而家 {n_correct} 個）')
        long_type = q.get('questionType') in ('syntax_translation', 'comprehension_theme', 'cross_passage', 'sentence_correction')
        maxlen = 24 if long_type else 12
        for o in opts:
            if len(o.get('text', '')) > maxlen:
                errors.append(f'{tag}: 選項 {o.get("id")} 超過 {maxlen} 字紅線（{len(o.get("text", ""))} 字）')
            roast = o.get('roast')
            if roast is not None and not o.get('isCorrect') and len(roast) > 18:
                warnings.append(f'{tag}: 選項 {o.get("id")} roast > 18 字（可證偽原則）')

        # 分級難度一致性檢核
        exp_sec = q.get('expectedTimeSec', 0)
        hint_text = (q.get('hint') or '').strip()
        if isinstance(tier, int) and tier in ALLOWED_TIERS:
            tier_expected_secs[tier].append(exp_sec)
            tier_option_counts[tier].append(len(opts))
            if tier == 0:
                if len(opts) != 2:
                    errors.append(f'{tag}: L0 熱身題必須為 2 選項（而家 {len(opts)}）')
                if exp_sec > 15:
                    errors.append(f'{tag}: L0 熱身題 expectedTimeSec 不得超過 15s（而家 {exp_sec}s）')
                if any(len(o.get('text', '')) > 10 for o in opts):
                    errors.append(f'{tag}: L0 熱身題選項過長（必須 ≤10 字以維持超直接難度一致）')
                if not hint_text:
                    errors.append(f'{tag}: L0 熱身題必須提供明確 hint')
            elif tier == 1:
                if not (2 <= len(opts) <= 3):
                    errors.append(f'{tag}: L1 基礎題必須為 2–3 選項（而家 {len(opts)}）')
                if not hint_text:
                    errors.append(f'{tag}: L1 基礎題必須提供明確 hint')
            elif tier == 2:
                if not (3 <= len(opts) <= 4):
                    errors.append(f'{tag}: L2 應用題必須為 3–4 選項以包含干擾項（而家 {len(opts)}）')
            elif tier == 3:
                if not (3 <= len(opts) <= 4):
                    errors.append(f'{tag}: L3 進階題必須為 3–4 選項（而家 {len(opts)}）')
                if pack.get('paperScope') == 'P1A' and not (exc and exc.get('isOriginalText')):
                    errors.append(f'{tag}: L3 進階題（P1A）必須引用官方原文（excerpt.isOriginalText=true）')
            elif tier == 4:
                if not (3 <= len(opts) <= 4):
                    errors.append(f'{tag}: L4 深入題必須為 3–4 選項（而家 {len(opts)}）')
                if exp_sec < 25:
                    errors.append(f'{tag}: L4 深入題 expectedTimeSec 應 ≥25s 以配合長題思考（而家 {exp_sec}s）')

        # 禁用術語
        blob = json.dumps(q, ensure_ascii=False)
        for term in BANNED_TERMS:
            if term in blob:
                errors.append(f'{tag}: 出現非香港官方術語「{term}」')

    print(f'{name}: {len(pack.get("questions", []))} 題')

# 全庫分級覆蓋與遞進檢核
print('\n五級難度分佈（L0–L4）：')
avg_secs = {}
avg_opts = {}
for t in ALLOWED_TIERS:
    cnt = global_tier_counts[t]
    bcnt = global_boss_counts[t]
    a_sec = sum(tier_expected_secs[t]) / len(tier_expected_secs[t]) if tier_expected_secs[t] else 0
    a_opt = sum(tier_option_counts[t]) / len(tier_option_counts[t]) if tier_option_counts[t] else 0
    avg_secs[t] = a_sec
    avg_opts[t] = a_opt
    print(f'  L{t}: {cnt:2d} 題（小 Boss {bcnt} 題）| 平均作答 {a_sec:.1f}s | 平均選項 {a_opt:.2f}')
    if cnt < MIN_QUESTIONS_PER_TIER:
        errors.append(f'L{t} 題數不足：需要至少 {MIN_QUESTIONS_PER_TIER} 題（而家 {cnt} 題）')
    if not (MIN_BOSS_PER_TIER <= bcnt <= MAX_BOSS_PER_TIER):
        errors.append(f'L{t} 小 Boss 題數須為 {MIN_BOSS_PER_TIER}–{MAX_BOSS_PER_TIER} 題（而家 {bcnt} 題）')

# 遞進檢查：由 L0 到 L4，平均作答時間與平均選項數必須單調不減，且 L4 明顯高於 L0
for t in range(4):
    if avg_secs[t + 1] < avg_secs[t]:
        errors.append(f'難度遞進失敗：L{t+1} 平均作答時間（{avg_secs[t+1]:.1f}s）低於 L{t}（{avg_secs[t]:.1f}s）')
    if avg_opts[t + 1] + 1e-9 < avg_opts[t]:
        errors.append(f'難度遞進失敗：L{t+1} 平均選項數（{avg_opts[t+1]:.2f}）低於 L{t}（{avg_opts[t]:.2f}）')
if avg_secs[4] <= avg_secs[0] + 10:
    errors.append(f'難度梯度不足：L4（{avg_secs[4]:.1f}s）須明顯高於 L0（{avg_secs[0]:.1f}s）')

print(f'\n掃描 {len(packs)} 個 pack，共 {sum(global_tier_counts.values())} 題')
if warnings:
    print(f'Warnings: {len(warnings)}')
    for w in warnings:
        print('  ⚠', w)
if errors:
    print(f'Errors: {len(errors)}')
    for e in errors:
        print('  ✗', e)
    sys.exit(1)
print('✓ 全部通過（0 Error）')
