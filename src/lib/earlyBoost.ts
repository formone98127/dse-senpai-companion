// UI 層前期好感加成工具（不修改 engine.ts）
// 規則：全新玩家頭 3 題答啱，UI 結算好感度額外固定 +10♥

export const EARLY_BOOST_CORRECT_LIMIT = 3;
export const EARLY_BOOST_BONUS = 10;

export interface EarlyBoostResult {
  effectiveDelta: number;
  boosted: boolean;
  bonus: number;
  nextCorrectCount: number;
  remainingAfter: number;
}

/**
 * 計算 UI 層實際入帳嘅好感度增量：
 * - 僅當答啱（isCorrect && baseDelta > 0）且先前累計答啱題數 < 3 時觸發固定 +10♥ 加成
 * - 答錯或負數增量（如 SPAM 扣分／押注失敗扣分）一律不加成
 */
export function applyEarlyAffectionBoost(
  baseDelta: number,
  isCorrect: boolean,
  priorCorrectCount: number
): EarlyBoostResult {
  const safePrior = Math.max(0, Math.floor(priorCorrectCount));
  if (!isCorrect) {
    return {
      effectiveDelta: baseDelta,
      boosted: false,
      bonus: 0,
      nextCorrectCount: safePrior,
      remainingAfter: Math.max(0, EARLY_BOOST_CORRECT_LIMIT - safePrior),
    };
  }

  const boosted = baseDelta > 0 && safePrior < EARLY_BOOST_CORRECT_LIMIT;
  const bonus = boosted ? EARLY_BOOST_BONUS : 0;
  const nextCorrectCount = safePrior + 1;
  return {
    effectiveDelta: baseDelta + bonus,
    boosted,
    bonus,
    nextCorrectCount,
    remainingAfter: Math.max(0, EARLY_BOOST_CORRECT_LIMIT - nextCorrectCount),
  };
}
