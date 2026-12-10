// 認真版 Phase 2：「今日抽問」排程、學姐解伏 conceptNote、獎券小賣部與 10% 神秘學姐現身邏輯
// 獨立模組：完全唔改 engine.ts / gameData.ts / DemoApp.tsx
import type { UserKnowledgeState, UserProfile } from './engine';
import { activeSenpais, upcomingSenpais, roster, type Senpai } from './gameData';
import {
  getQuestionsForPoint,
  playablePoints,
  type KnowledgePoint,
  type PointQuestion,
} from './packsData';

// ============================================================================
// 1. 認真版專屬遊戲進度存檔（獨立 key，與 /demo 互不干擾）
// ============================================================================

export const SERIOUS_META_STORAGE_KEY = 'dse_senpai_serious_meta_v1';

export interface SeriousMetaState {
  raffleTickets: number;
  canteenSpent: number;
  revealedSenpais: Record<string, boolean>;
  dailySessionsCompleted: number;
  lastSessionDate?: string;
}

export function createDefaultSeriousMeta(): SeriousMetaState {
  return {
    raffleTickets: 0,
    canteenSpent: 0,
    revealedSenpais: {},
    dailySessionsCompleted: 0,
  };
}

export function loadSeriousMeta(): SeriousMetaState {
  if (typeof window === 'undefined') return createDefaultSeriousMeta();
  try {
    const raw = window.localStorage.getItem(SERIOUS_META_STORAGE_KEY);
    if (!raw) return createDefaultSeriousMeta();
    const parsed = JSON.parse(raw) as Partial<SeriousMetaState>;
    const revealed: Record<string, boolean> = {};
    if (parsed.revealedSenpais && typeof parsed.revealedSenpais === 'object') {
      for (const [k, v] of Object.entries(parsed.revealedSenpais)) {
        if (v === true) revealed[k] = true;
      }
    }
    return {
      raffleTickets:
        typeof parsed.raffleTickets === 'number' && Number.isFinite(parsed.raffleTickets)
          ? Math.max(0, Math.floor(parsed.raffleTickets))
          : 0,
      canteenSpent:
        typeof parsed.canteenSpent === 'number' && Number.isFinite(parsed.canteenSpent)
          ? Math.max(0, Math.floor(parsed.canteenSpent))
          : 0,
      revealedSenpais: revealed,
      dailySessionsCompleted:
        typeof parsed.dailySessionsCompleted === 'number' && Number.isFinite(parsed.dailySessionsCompleted)
          ? Math.max(0, Math.floor(parsed.dailySessionsCompleted))
          : 0,
      lastSessionDate: typeof parsed.lastSessionDate === 'string' ? parsed.lastSessionDate : undefined,
    };
  } catch {
    return createDefaultSeriousMeta();
  }
}

export function saveSeriousMeta(meta: SeriousMetaState): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(SERIOUS_META_STORAGE_KEY, JSON.stringify(meta));
}

export function getSelectableSenpais(revealedSenpais: Record<string, boolean>): Senpai[] {
  return roster.filter(s => s.status === 'active' || Boolean(revealedSenpais[s.id]));
}

// ============================================================================
// 2. 「今日抽問」組卷引擎（SM-2 遺忘曲線 + pointIds/prereq 依賴）
// ============================================================================

export type DailyItemRole = 'new' | 'due_review' | 'random_review';

export interface DailyQuizItem {
  question: PointQuestion;
  point: KnowledgePoint;
  role: DailyItemRole;
}

export interface DailyQuizPlan {
  mode: 'new_plus_due' | 'new_plus_random' | 'first_new_only' | 'pure_review';
  newPoint: KnowledgePoint | null;
  items: DailyQuizItem[];
  dueReviewCount: number;
  randomReviewCount: number;
  learnedCount: number;
  totalPlayableCount: number;
}

const playableIdSet = new Set(playablePoints.map(p => p.id));

function isPointLearned(
  pointId: string,
  completedSet: Set<string>,
  knowledgeStates: Record<string, UserKnowledgeState>
): boolean {
  if (completedSet.has(pointId)) return true;
  const st = knowledgeStates[pointId];
  return Boolean(st && st.srs.repetitions > 0);
}

function shuffleCopy<T>(arr: T[], rng: () => number): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * 計算「今日抽問」題單：
 * - 1 個新知識點（3 題，按 prereq 依賴挑最前可學點）＋ 2–3 題到期 SM-2 重溫題
 * - 無到期重溫時：新點 3 題 ＋ 2 題隨機已學點重溫（優先相關 pointIds / prereq）
 * - 新手未學任何點時：首個基礎新點 3 題
 * - 70 基礎點全部學晒時：純重溫混抽（6 題，到期優先）
 */
export function buildDailyQuizSession(
  profile: UserProfile,
  completedPoints: string[],
  nowMs = Date.now(),
  rng: () => number = Math.random
): DailyQuizPlan {
  const completedSet = new Set(completedPoints);
  const states = profile.knowledgeStates;

  const learnedPoints: KnowledgePoint[] = [];
  const unlearnedPoints: KnowledgePoint[] = [];

  for (const pt of playablePoints) {
    if (isPointLearned(pt.id, completedSet, states)) {
      learnedPoints.push(pt);
    } else {
      unlearnedPoints.push(pt);
    }
  }

  // 1) 按 prereq 依賴挑選今日 1 個新知識點
  let newPoint: KnowledgePoint | null = null;
  if (unlearnedPoints.length > 0) {
    newPoint =
      unlearnedPoints.find(pt => {
        const playablePrereqs = (pt.prereq ?? []).filter(pid => playableIdSet.has(pid));
        return playablePrereqs.every(pid => isPointLearned(pid, completedSet, states));
      }) ?? unlearnedPoints[0];
  }

  // 收集新點的關聯依賴 pointIds（prereq + 新點題目的跨點 pointIds）
  const relatedPointIds = new Set<string>();
  const newItems: DailyQuizItem[] = [];
  if (newPoint) {
    for (const pid of newPoint.prereq ?? []) relatedPointIds.add(pid);
    const newQs = getQuestionsForPoint(newPoint.id).slice(0, 3);
    for (const q of newQs) {
      for (const pid of q.pointIds) {
        if (pid !== newPoint.id) relatedPointIds.add(pid);
      }
      newItems.push({ question: q, point: newPoint, role: 'new' });
    }
  }

  const usedQIds = new Set<string>(newItems.map(i => i.question.qId));

  // 2) 找出所有 SM-2 到期重溫點（已學且 nextReviewAt <= nowMs）
  const duePoints = learnedPoints
    .filter(pt => {
      if (newPoint && pt.id === newPoint.id) return false;
      const st = states[pt.id];
      return Boolean(st && st.srs.nextReviewAt <= nowMs);
    })
    .sort((a, b) => {
      // 與今日新點有依賴關聯嘅到期點優先，其次按到期最早、熟練度最低
      const relA = relatedPointIds.has(a.id) ? 0 : 1;
      const relB = relatedPointIds.has(b.id) ? 0 : 1;
      if (relA !== relB) return relA - relB;
      const stA = states[a.id];
      const stB = states[b.id];
      const diff = (stA?.srs.nextReviewAt ?? 0) - (stB?.srs.nextReviewAt ?? 0);
      if (diff !== 0) return diff;
      return (stA?.masteryScore ?? 0.3) - (stB?.masteryScore ?? 0.3);
    });

  const pickReviewItemsFromPoints = (
    points: KnowledgePoint[],
    targetCount: number,
    role: 'due_review' | 'random_review'
  ): DailyQuizItem[] => {
    const picked: DailyQuizItem[] = [];
    if (points.length === 0 || targetCount <= 0) return picked;

    // 第一輪：每個點各抽 1 題（避免重溫全擠在同一點）
    for (const pt of points) {
      if (picked.length >= targetCount) break;
      const qs = getQuestionsForPoint(pt.id).filter(q => !usedQIds.has(q.qId));
      if (qs.length === 0) continue;
      const chosen = qs[Math.floor(rng() * qs.length)];
      usedQIds.add(chosen.qId);
      picked.push({ question: chosen, point: pt, role });
    }

    // 若已學點數量少於目標題數（例如剛學完第 1 個點），再從同池補抽不重複題目
    if (picked.length < targetCount) {
      for (const pt of points) {
        if (picked.length >= targetCount) break;
        const qs = shuffleCopy(
          getQuestionsForPoint(pt.id).filter(q => !usedQIds.has(q.qId)),
          rng
        );
        for (const chosen of qs) {
          if (picked.length >= targetCount) break;
          usedQIds.add(chosen.qId);
          picked.push({ question: chosen, point: pt, role });
        }
      }
    }

    return picked;
  };

  // Case C：全部 70 基礎點已學晒 -> 純重溫混抽（6 題）
  if (!newPoint) {
    const pureTarget = 6;
    const dueItems = pickReviewItemsFromPoints(duePoints, pureTarget, 'due_review');
    const dueIdSet = new Set(duePoints.map(p => p.id));
    const remainingLearned = shuffleCopy(
      learnedPoints.filter(p => !dueIdSet.has(p.id)),
      rng
    ).sort((a, b) => (states[a.id]?.masteryScore ?? 0.5) - (states[b.id]?.masteryScore ?? 0.5));
    const fillerItems = pickReviewItemsFromPoints(
      remainingLearned.length > 0 ? remainingLearned : learnedPoints,
      pureTarget - dueItems.length,
      'random_review'
    );
    const items = [...dueItems, ...fillerItems];
    return {
      mode: 'pure_review',
      newPoint: null,
      items,
      dueReviewCount: dueItems.length,
      randomReviewCount: fillerItems.length,
      learnedCount: learnedPoints.length,
      totalPlayableCount: playablePoints.length,
    };
  }

  // Case A：有新點 + 有 SM-2 到期重溫 -> 新點 3 題 + 2–3 題到期重溫（共 5–6 題）
  if (duePoints.length > 0) {
    const dueTarget = duePoints.length >= 2 ? 3 : 2;
    const dueItems = pickReviewItemsFromPoints(duePoints, dueTarget, 'due_review');
    return {
      mode: 'new_plus_due',
      newPoint,
      items: [...newItems, ...dueItems],
      dueReviewCount: dueItems.length,
      randomReviewCount: 0,
      learnedCount: learnedPoints.length,
      totalPlayableCount: playablePoints.length,
    };
  }

  // Case B：無到期重溫，但有已學點 -> 新點 3 題 + 2 題隨機已學點重溫（共 5 題）
  const reviewableLearned = learnedPoints.filter(p => p.id !== newPoint.id);
  if (reviewableLearned.length > 0) {
    const relatedLearned = reviewableLearned.filter(p => relatedPointIds.has(p.id));
    const otherLearned = shuffleCopy(
      reviewableLearned.filter(p => !relatedPointIds.has(p.id)),
      rng
    );
    const orderedPool = [...shuffleCopy(relatedLearned, rng), ...otherLearned];
    const randomItems = pickReviewItemsFromPoints(orderedPool, 2, 'random_review');
    return {
      mode: 'new_plus_random',
      newPoint,
      items: [...newItems, ...randomItems],
      dueReviewCount: 0,
      randomReviewCount: randomItems.length,
      learnedCount: learnedPoints.length,
      totalPlayableCount: playablePoints.length,
    };
  }

  // Case D：全新開始（0 已學點）-> 先清首個新知識點（3 題）
  return {
    mode: 'first_new_only',
    newPoint,
    items: newItems,
    dueReviewCount: 0,
    randomReviewCount: 0,
    learnedCount: 0,
    totalPlayableCount: playablePoints.length,
  };
}

/** 完局派發獎券數（1–2 張）：完成即派 1 張；答對率 ≥ 80% 派 2 張 */
export function calcSessionTickets(correctCount: number, totalCount: number): 1 | 2 {
  if (totalCount <= 0) return 1;
  return correctCount / totalCount >= 0.8 ? 2 : 1;
}

// ============================================================================
// 3. 8 位學姐答錯安慰台詞 + 解伏引導口吻（貼 persona）
// ============================================================================

const PERSONA_COMFORT_LINES: Record<string, readonly string[]> = {
  senpai_gentle_yumi: [
    '唔緊要呀～呢個概念本來就好多同學會撈亂，我哋記低個伏位下次就實避到！',
    '慢慢嚟唔使急～依家錯咗先知道邊度易中伏，好過入考場先發現㗎～',
    '乖啦唔好灰心！我幫你用螢光筆劃低咗重點，睇完即刻清晒！',
  ],
  senpai_strict_chloe: [
    '唓，中伏咪中伏囉！好彩係喺我面前錯唔係考評局面前錯——睇實下面句重點！',
    '喂！呢個基本概念都俾條題目陰到？聽住我講一次，唔准再錯第二次！',
    '唔好發呆啦，錯一題唔會死人，但唔記低個伏位就真係會失分。睇清楚！',
  ],
  senpai_speed_kiki: [
    'Whoa 煞一煞掣！呢題唔係手慢，係中咗概念伏位——記低口訣下題即刻秒殺返！',
    '唔緊要！當熱身踩一腳油門失手，捉住呢個關鍵字下次一眼睇穿！',
    '差少少啫！呢類題最忌靠感覺撞，睇完呢句解伏即刻搵返個節奏！',
  ],
  senpai_night_mina: [
    '靜一靜，唔使自責。深夜溫書最緊要清概念，睇實呢句定義就會好穩。',
    '飲啖暖水停一秒。呢個位好易睇漏細節，我幫你記低咗核心要點。',
    '錯一題反而記得更牢——開住盞枱燈，我哋將呢個概念靜靜理順佢。',
  ],
  senpai_visual_sora: [
    '哎呀今次構圖差少少失焦～喺個腦換個角度睇一次，個重點即刻彈出嚟！',
    '唔緊要呀！好多人一望文字就會暈，抓住下面個核心畫面就一眼通！',
    '微調一下焦距就得～呢個概念其實超直覺，睇完呢句下次一定秒穿！',
  ],
  senpai_system_rachel: [
    '偵測到概念斷點。無須擔心，依家即刻 patch 返呢條核心規則就零漏洞。',
    '誤差已記錄。呢類錯誤通常源於忽略邊界條件，核對返下面句要點。',
    '好，又捉到一個盲點。把呢句概念邏輯存入系統，下次準確率就會上升。',
  ],
  senpai_hype_tasha: [
    '冇有怕！！跌低即刻彈返起身先係真戰士！食咗下面句秘笈下題一定掂！',
    '唔緊要！呢球當熱身炒粉，記住呢個核心位下一球即刻入樽！',
    '加油加油！捉到個伏位即係又升級啦，望一眼解伏我哋繼續衝！',
  ],
  senpai_mind_vivi: [
    '呼…Marker 就係專登喺呢度設陷阱。既然睇穿咗佢個心思，下次陰你唔到啦～',
    '差一點點就避過個伏呢…靜心睇清呢句關鍵，你嘅直覺會越嚟越準。',
    '唔好被題幹字眼帶偏呀，記住下面呢條本質，所有變種題都一網打盡。',
  ],
};

const PERSONA_NOTE_LEAD: Record<string, string> = {
  senpai_gentle_yumi: 'Yumi 輕聲提你',
  senpai_strict_chloe: 'Chloe 劃紅線點醒',
  senpai_speed_kiki: 'Kiki 秒殺口訣',
  senpai_night_mina: 'Mina 深夜筆記',
  senpai_visual_sora: 'Sora 視覺解伏',
  senpai_system_rachel: 'Rachel 系統重點',
  senpai_hype_tasha: 'Tasha 打氣解伏',
  senpai_mind_vivi: 'Vivi 讀心拆招',
};

export function getPersonaComfortLine(senpaiId: string, seed = 0): string {
  const pool = PERSONA_COMFORT_LINES[senpaiId] ?? PERSONA_COMFORT_LINES.senpai_gentle_yumi;
  return pool[Math.abs(seed) % pool.length];
}

export function getConceptNoteLead(senpaiId: string): string {
  return PERSONA_NOTE_LEAD[senpaiId] ?? '學姐解伏重點';
}

// ============================================================================
// 4. 每知識點一條 conceptNote（70 基礎點完整覆蓋 + 通用保底）
// ============================================================================

export const DEFAULT_CONCEPT_NOTE =
  '做概念題唔使急住狂計，先捉緊定義、符號方向同埋隱含條件（例如分母／最高次項係數唔可以係 $0$）就唔會中伏！';

export const POINT_CONCEPT_NOTES: Record<string, string> = {
  MATH_QUAD_SOLVE_FACTOR: '因式法一定要右邊等於 $0$ 先用零積性質，千祈唔可以兩邊約走含 $x$ 嘅公因式（會漏根）！',
  MATH_QUAD_BUILD_FROM_ROOTS: '已知兩根 $\\alpha, \\beta$，方程必寫成 $k(x - \\alpha)(x - \\beta) = 0$（$k \\ne 0$），括號內符號同根相反！',
  MATH_QUAD_SOLVE_GRAPH: '二次方程 $ax^2 + bx + c = 0$ 嘅實根就係拋物線 $y = ax^2 + bx + c$ 同 $x$ 軸交點嘅 $x$ 坐標。',
  MATH_QUAD_SOLVE_FORMULA: '套二次公式前必先整理成標準式 $ax^2 + bx + c = 0$，負係數代入一定要加括號！',
  MATH_QUAD_DISCRIMINANT_NATURE: '判別式 $\\Delta = b^2 - 4ac$：$>0$ 兩相異實根、$=0$ 一重根、$<0$ 沒有實根（唔好漏講「實」字）。',
  MATH_QUAD_DISCRIMINANT_PARAM: '見到「二次方程有實根」，除咗寫 $\\Delta \\ge 0$，仲要檢查 $x^2$ 係數唔可以等於 $0$！',
  MATH_QUAD_WORD_PROB: '應用題解出兩個根之後，一定要用現實條件（長度／時間／人數 $>0$）檢驗並捨去不合理解。',
  MATH_QUAD_NUM_SYSTEM: '有理數可寫成分數（包括循環小數）；不循環無限小數（如 $\\pi, \\sqrt{2}$）先係無理數。',
  MATH_FUNC_CONCEPT: '函數定義核心：每個輸入 $x$ 只可對應「唯一一個」輸出 $y$（垂直線測試最多一個交點）。',
  MATH_FUNC_NOTATION_EVAL: '圖像經過點 $(a, b)$ 就直接等於 $f(a) = b$；代入負數到 $f(x)$ 記住幫整個負數加括號。',
  MATH_FUNC_QUAD_OPEN_INTERCEPT: '拋物線 $y = ax^2 + bx + c$：$a$ 定開口方向，$c$ 係 $y$ 截距，$\\Delta$ 定同 $x$ 軸有幾多個交點。',
  MATH_FUNC_QUAD_VERTEX_AXIS: '頂點式 $y = a(x - h)^2 + k$ 嘅頂點係 $(h, k)$、對稱軸係 $x = h$——記住 $h$ 要反號、$k$ 唔反號！',
  MATH_FUNC_QUAD_GRAPH_EXTREMUM: '開口向上（$a>0$）喺頂點取極小值；開口向下（$a<0$）喺頂點取極大值，極值係頂點嘅 $y$ 坐標！',
  MATH_POLY_DIV: '除法算式 $P(x) = D(x)Q(x) + R(x)$ 中，餘式次數必嚴格低於除式次數，排列同補零項好關鍵。',
  MATH_POLY_REM_THM: '餘式定理：$f(x)$ 除以 $ax - b$ 嘅餘數就係 $f\\left(\\frac{b}{a}\\right)$，令除式等於 $0$ 即搵到代入值！',
  MATH_POLY_REM_QUAD_DIV: '除以二次式時，餘式最多係一次式 $Ax + B$，可以設商式同代入除式嘅根消走 $Q(x)$！',
  MATH_POLY_FACTOR_THM: '因式定理係餘式定理特例：$ax - b$ 係因式 $\\iff f\\left(\\frac{b}{a}\\right) = 0$（餘數為零）。',
  MATH_POLY_FACTOR_CUBIC: '立方和差口訣：$a^3 \\pm b^3 = (a \\pm b)(a^2 \\mp ab + b^2)$，記住中間項係 $\\mp ab$ 唔係 $2ab$！',
  MATH_VAR_DIRECT: '正變 $y = kx$ 係「同比例倍增」：兩個量嘅比值 $\\frac{y}{x} = k$ 保持常數，唔係加固定常數。',
  MATH_VAR_INVERSE: '反變 $y = \\frac{k}{x}$ 係「積為常數」$xy = k$：$x$ 變 $2$ 倍，$y$ 就變一半！',
  MATH_VAR_GRAPH: '正變圖像係過原點 $(0, 0)$ 嘅直線；反變圖像係唔會掂到兩條坐標軸嘅雙曲線。',
  MATH_VAR_JOINT: '聯變只需設「一個」總常數 $k$（如 $z = kxy$），千祈唔好每個變量各設一個 $k$！',
  MATH_VAR_PARTIAL: '部分變係兩部分相加，必須設「兩個獨立非零常數」$k_1, k_2$，例如 $y = k_1 + k_2 x$！',
  MATH_INEQLP_COMP_AND: '「和（AND）」係取交集（重疊部分），兩個條件要同時滿足先算解。',
  MATH_INEQLP_COMP_OR: '「或（OR）」係取聯集（合併全部），只要滿足其中一邊就成立。',
  MATH_INEQLP_TRIANGLE: '三角形三邊必滿足「兩邊之和 $>$ 第三邊」，即第三邊長度嚴格夾喺「兩邊之差」同「兩邊之和」之間。',
  MATH_INEQLP_QUAD_GRAPH: '解二次不等式先令 $x^2$ 係數為正（開口向上）：$>0$ 取兩側（大過大、細過細），$<0$ 取中間！',
  MATH_GRAPH_COMPARE_F: '辨識圖像靠三大特徵：直線（一次）、拋物線（二次）、波浪週期（三角）同水平線（常值）。',
  MATH_GRAPH_SOLVE_EQ: '用圖像解 $f(x) = k$ 就係畫水平線 $y = k$，讀出佢同曲線交點嘅 $x$ 坐標！',
  MATH_GRAPH_SOLVE_INEQ: '解 $f(x) \\ge k$ 睇曲線位於 $y = k$「上方連線上」嘅 $x$ 區間；嚴格 $>$ 就唔包交點！',
  MATH_LINE_EQUATION_FIND: '求直線方程只要搵齊「一點＋斜率」或「斜率＋$y$ 截距」，代入點斜式或斜截式最穩陣。',
  MATH_LINE_FEATURES: '把一般式 $Ax + By + C = 0$ 化為 $y = mx + c$，一眼讀晒斜率 $m = -\\frac{A}{B}$ 同 $y$ 截距 $c$！',
  MATH_LINE_PAR_PERP: '平行線斜率相等（$m_1 = m_2$）；垂直線斜率相乘等於 $-1$（口訣：倒數加負號）！',
  MATH_LINE_INCLINATION: '斜率 $m = \\tan \\theta$（$\\theta$ 係同正 $x$ 軸逆時針夾角）：銳角斜率正、鈍角斜率負、$90^\\circ$ 無定義。',
  MATH_LINE_INTERSECT: '比較兩直線斜率同截距：斜率唔同唯一交點；斜率同但截距唔同就平行無解；兩樣都同就重合無限解！',
  MATH_CIRCPROP_CHORD_BISECT: '圓心垂直於弦必平分弦；反過嚟連去弦中點亦垂直於弦（前提：條弦唔係直徑！）。',
  MATH_CIRCPROP_CHORD_DIST: '同圓內「弦越長、離圓心越近」；等長弦必同圓心等距，反之亦然。',
  MATH_CIRCPROP_ARC_CHORD: '同圓或等圓入面，弧長、圓心角、圓周角成正比；等弧對等弦，但留意「弧變兩倍，弦唔會變兩倍」！',
  MATH_CIRCPROP_ANG_CENTER: '圓心角等於同弧所對圓周角嘅兩倍——記住要對準「同一段弧」，優弧對應嘅係反角圓心角！',
  MATH_CIRCPROP_ANG_SAME_SEG: '同弓形內嘅圓周角一定相等，而且弧長比例直接等於所對圓周角比例！',
  MATH_CIRCPROP_ANG_SEMICIRC: '見到直徑即刻諗「半圓上圓周角 $= 90^\\circ$」；反之直角圓周角所對嘅弦必係直徑！',
  MATH_CIRCPROP_CYCLIC_PROP: '圓內接四邊形兩大武器：對角之和 $= 180^\\circ$、外角 $=$ 內對角（四隻頂點必須全喺圓周上！）。',
  MATH_LOCUS_CONCEPT: '軌跡係「所有滿足指定幾何條件嘅點所組成嘅集合（路徑）」，唔係單單一兩點。',
  MATH_LOCUS_DESC_POINT: '與一定點等距嘅軌跡係「圓」；與兩定點等距嘅軌跡係「垂直平分線」！',
  MATH_LOCUS_DESC_LINE: '與一直線等距嘅軌跡係「兩條平行線」；與兩相交直線等距係「兩條互相垂直嘅角平分線」！',
  MATH_LOCUS_EQ_LINE: '設動點 $P(x, y)$ 再把幾何條件（如 $PA = PB$）寫成距離公式平方化簡，就會出到軌跡方程。',
  MATH_LOCUS_EQ_CIRC_PARAB: '距離定點常數出圓方程；到定點與定直線等距出拋物線——記住設 $P(x, y)$ 後兩邊平方去根號。',
  MATH_CIRCEQ_STD_GEN: '圓嘅標準式 $(x - h)^2 + (y - k)^2 = r^2$：圓心 $(h, k)$ 記得反號，右邊係 $r^2$ 唔係 $r$！',
  MATH_CIRCEQ_THREE_PTS: '不共線三點可唯一確定一個圓；切於兩坐標軸時，圓心到兩軸距離都等於半徑 $r$。',
  MATH_CIRCEQ_FEATURES: '讀一般式圓心前，必先確保 $x^2, y^2$ 係數都係 $1$！再睇 $PG$ 同 $r$ 比較圓內／圓上／圓外。',
  MATH_TRIG_ANY_ANGLE: '用 CAST 口訣睇四象限正負號：I 全正、II 只 $\\sin$ 正、III 只 $\\tan$ 正、IV 只 $\\cos$ 正。',
  MATH_TRIG_REDUCE_ID: '化簡三角角口訣：「奇變偶不變，符號看象限」（$90^\\circ, 270^\\circ$ 變函數名，$180^\\circ, 360^\\circ$ 唔變）。',
  MATH_TRIG_FUNC_GRAPH: '$\\sin x, \\cos x$ 永遠夾喺 $[-1, 1]$ 之間、週期 $360^\\circ$；留意負係數會令極大極小值反轉！',
  MATH_TRIG_EQ_BASIC: '解 $0^\\circ$ 至 $360^\\circ$ 三角方程要先由正負號定出「兩個象限」，千祈唔好只寫參考角一個解！',
  MATH_DISP_CONCEPT: '離差量度數據「分散程度」，同平均值高低無關；全部數據相同時，所有離差度量都等於 $0$。',
  MATH_DISP_RANGE_IQR_UNGRP: '搵分佈域同四分位數之前，第一步必定係把數據「由小至大排序」，而且離差永不為負！',
  MATH_DISP_RANGE_IQR_GRP: '從累積頻數曲線讀 $Q_1, Q_3$ 要用總頻數 $N$ 嘅 $25\\%$ 同 $75\\%$ 位置，再相減得 $\\text{IQR} = Q_3 - Q_1$。',
  MATH_DISP_BOXPLOT: '框線圖五數順序係「最小、$Q_1$、中位數、$Q_3$、最大」：箱嘅闊度就係 $\\text{IQR}$，全長係分佈域！',
  MATH_DISP_SD_VAR_UNGRP: '方差等於標準差嘅平方（$\\text{Var} = \\sigma^2$），標準差同原數據同單位，而且 $0 < \\sigma < 1$ 時方差反而較細！',
  MATH_DISP_SD_VAR_GRP: '分組數據用「組中點」代表全組計算標準差，得出嘅只係「估計值（近似值）」而非精確值。',
  MATH_DISP_COMPARE_CHOICE: '數據含極端值時，用四分位數間距（IQR）最穩陣，因為分佈域同標準差都會俾極端值拉歪！',
  MATH_DISP_EFFECT_INSERT_DEL: '喺數據集加一個等於平均值嘅數，分佈域不變而標準差會變細；刪去極端值會令離差收細。',
  MATH_STATUSE_SAMPLING: '概率抽樣確保每個個體都有已知非零中選機會；方便抽樣或網上自願投票屬於非概率抽樣，易有偏差！',
  MATH_STATUSE_QUESTIONNAIRE: '問卷選項一定要「互斥（唔重疊）」兼「窮盡（無遺漏）」，題目字眼亦唔可以帶有引導性。',
  MATH_STATUSE_MISUSE: '睇穿誤導統計圖兩大招：檢查「縱軸有冇截斷（唔由 $0$ 開始）」同埋「圖形邊長放大令面積變平方倍」！',
  MATH_STATUSE_EVAL_REPORT: '評估調查報告要睇清：樣本大細、抽樣方式係咪隨機、回應率同機構有冇利益衝突，唔好淨睇標題數字！',
  MATH_ADVAPP_SURVEY_GRAPH: '解讀生活圖像捉實兩軸意義同「斜率＝變化率」：水平線代表唔變，下窄上闊注水斜率會先陡後緩！',
  MATH_ADVINQ_MODELING_FORMULATE: '數學建模第一步係先作合理簡化假設並清晰界定變量同條件，而唔係一開始就追求完美細節。',
  MATH_ADVINQ_MODELING_VALIDATE: '建模計完數唔算完：必須檢驗模型嘅有效定義域同現實限制（例如唔可能無限降溫到負數），有偏差要修正參數。',
  MATH_ADVINQ_CONJECTURE_COMM: '試幾個特例只係「歸納猜想」，搵到「一個反例」就足以推翻命題，要嚴格證明先算成立！',
};

export function getConceptNoteForQuestion(question: PointQuestion, pointId?: string): string {
  if (question.conceptNote && question.conceptNote.trim()) {
    return question.conceptNote.trim();
  }
  const pid = pointId ?? question.pointIds[0] ?? question.nodeId;
  if (pid && POINT_CONCEPT_NOTES[pid]) {
    return POINT_CONCEPT_NOTES[pid];
  }
  if (question.hint && question.hint.trim()) {
    return question.hint.trim();
  }
  return DEFAULT_CONCEPT_NOTE;
}

// ============================================================================
// 5. 偶發神秘現身（未出現過嘅學姐 10% 機會喺完局後現身）
// ============================================================================

export interface MysterySenpaiMeta {
  id: string;
  personaTag: string;
  personaLine: string;
  revealGreeting: string;
  accentColor: string;
}

export const MYSTERY_SENPAI_META: Record<string, MysterySenpaiMeta> = {
  senpai_night_mina: {
    id: 'senpai_night_mina',
    personaTag: '冷艷深夜系',
    personaLine: '深夜枱燈伴讀學姐 · 語氣平靜但一句點醒核心定義',
    revealGreeting: '咁夜仲搭緊車溫書呀？你份堅持幾令人欣賞——下次抽問，我都可以陪你清概念。',
    accentColor: '#A78BFA',
  },
  senpai_visual_sora: {
    id: 'senpai_visual_sora',
    personaTag: '名模視覺系',
    personaLine: '視覺圖解學姐 · 擅長用草圖一眼拆穿幾何同坐標伏位',
    revealGreeting: '哈囉！啱啱留意到你清概念嘅速度幾有型～以後圖像題交俾我同你畫穿佢！',
    accentColor: '#38BDF8',
  },
  senpai_system_rachel: {
    id: 'senpai_system_rachel',
    personaTag: '智性系統系',
    personaLine: '系統整理學姐 · 用遺忘曲線同邏輯結構幫你清零漏洞',
    revealGreeting: '觀察到你嘅 SM-2 學習節奏非常穩定。我正式加入你嘅伴讀名單，幫你優化重溫效率。',
    accentColor: '#34D399',
  },
  senpai_hype_tasha: {
    id: 'senpai_hype_tasha',
    personaTag: '陽光熱血系',
    personaLine: '熱血打氣學姐 · 連擊衝刺幫你將搭車倦意一掃而空',
    revealGreeting: 'Yo！！見到你咁努力抽問清點，我忍唔住衝出嚟同你擊掌！之後一齊衝 5** 呀！',
    accentColor: '#FB923C',
  },
  senpai_mind_vivi: {
    id: 'senpai_mind_vivi',
    personaTag: '空靈讀心系',
    personaLine: '讀心拆招學姐 · 專門睇穿考評局 Marker 陷阱字眼',
    revealGreeting: '剛才感應到你避開咗幾個 Marker 伏位呢…既然咁有緣，以後由我同你拆穿出題人心思。',
    accentColor: '#F472B6',
  },
};

export const MYSTERY_REVEAL_CHANCE = 0.1;

/** 完局後 10% 機會從未出現過嘅學姐中抽出 1 位現身 */
export function rollMysteryReveal(
  revealedSenpais: Record<string, boolean>,
  rng: () => number = Math.random
): { senpai: Senpai; meta: MysterySenpaiMeta } | null {
  const unrevealed = upcomingSenpais.filter(s => !revealedSenpais[s.id]);
  if (unrevealed.length === 0) return null;
  if (rng() >= MYSTERY_REVEAL_CHANCE) return null;
  const senpai = unrevealed[Math.floor(rng() * unrevealed.length)];
  const meta = MYSTERY_SENPAI_META[senpai.id] ?? {
    id: senpai.id,
    personaTag: senpai.title,
    personaLine: senpai.specialty ?? '新登場伴讀學姐',
    revealGreeting: '你好呀！以後抽問清概念，就由我陪你一齊行啦～',
    accentColor: senpai.themeColor ?? '#F59E0B',
  };
  return { senpai, meta };
}

export function getCompanionSenpai(selectedId: string, revealedSenpais: Record<string, boolean>): Senpai {
  const selectable = getSelectableSenpais(revealedSenpais);
  return selectable.find(s => s.id === selectedId) ?? activeSenpais[0];
}
