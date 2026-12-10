#!/usr/bin/env python3
"""中文科題庫機驗：schema 欄位、單一正解、選項數、字數紅線、引文與 EDB 官方原文逐字比對。
用法：python scripts/validate_chin_packs.py
"""
import json, re, sys, glob, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PACK_DIR = os.path.join(ROOT, 'data', 'chin_packs')
REF_DIR = os.path.join(ROOT, 'scripts', 'reference_texts')

ALLOWED_PAPERS = {'P1A', 'P1B', 'P2A', 'P2B'}
# 香港官方術語檢核：出現台灣／內地慣用詞即 Error
BANNED_TERMS = ['譬喻', '轉化', '映襯', '此致敬禮', '贅述', '矯治']

errors = []
warnings = []
packs = sorted(glob.glob(os.path.join(PACK_DIR, 'unit_*.json')))
if not packs:
    errors.append('data/chin_packs 內完全冇 unit_*.json')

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
    for q in pack.get('questions', []):
        qid = q.get('qId', '?')
        tag = f'{name}:{qid}'
        if qid in seen_qids:
            errors.append(f'{tag}: qId 重複')
        seen_qids.add(qid)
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
            if len(sp.get('tone', '')) > 8: errors.append(f'{tag}: stemParts.tone > 8 字')
            if len(sp.get('body', '')) > 26: errors.append(f'{tag}: stemParts.body > 26 字')
            if len(sp.get('ask', '')) > 14: errors.append(f'{tag}: stemParts.stemParts.ask > 14 字')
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
                errors.append(f'{tag}: 選項 {o.get("id")} 超過 {maxlen} 字紅線')
            roast = o.get('roast')
            if roast is not None and not o.get('isCorrect') and len(roast) > 18:
                warnings.append(f'{tag}: 選項 {o.get("id")} roast > 18 字（可證偽原則）')
        # 禁用術語
        blob = json.dumps(q, ensure_ascii=False)
        for term in BANNED_TERMS:
            if term in blob:
                errors.append(f'{tag}: 出現非香港官方術語「{term}」')

    print(f'{name}: {len(pack.get("questions", []))} 題')

print(f'\n掃描 {len(packs)} 個 pack')
if warnings:
    print(f'Warnings: {len(warnings)}')
    for w in warnings: print('  ⚠', w)
if errors:
    print(f'Errors: {len(errors)}')
    for e in errors: print('  ✗', e)
    sys.exit(1)
print('✓ 全部通過（0 Error）')
