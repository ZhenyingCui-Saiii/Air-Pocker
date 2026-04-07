'use strict';
window.AirPoker = window.AirPoker || {};

AirPoker.CrazyAI = (() => {
  const { evaluate, compare } = AirPoker.HandEvaluator;
  const C = AirPoker.Constants;

  // ─── 从 n 张牌中枚举所有 C(n,5) 的下标组合 ───────────────────────

  function _combos(n) {
    const result = [];
    function pick(start, cur) {
      if (cur.length === 5) { result.push([...cur]); return; }
      const need = 5 - cur.length;
      for (let i = start; i <= n - need; i++) {
        cur.push(i);
        pick(i + 1, cur);
        cur.pop();
      }
    }
    pick(0, []);
    return result;
  }

  // ─── 从手牌中选出最优的 5 张（返回下标数组）─────────────────────────

  function _bestFive(hand) {
    if (hand.length <= 5) return hand.map((_, i) => i);

    let bestIdx = null;
    let bestEv  = null;

    for (const indices of _combos(hand.length)) {
      const cards = indices.map(i => hand[i]);
      const ev = evaluate(cards);
      if (!bestEv || compare(ev, bestEv) > 0) {
        bestEv  = ev;
        bestIdx = indices;
      }
    }
    return bestIdx;
  }

  // ─── AI 选牌决策 ──────────────────────────────────────────────────
  // 返回需要调用 toggleCardSelection 的下标数组

  function decideBuild(state) {
    return _bestFive(state.ai.hand);
  }

  // ─── AI 下注决策（与经典模式一致）────────────────────────────────

  function makeBettingDecision(state) {
    const { round, ai } = state;
    const { aiCard, playerCard, currentBetAmount, bettingHistory } = round;

    const aiRank  = aiCard.handRank;
    const estRank = _estimateRank(playerCard.sum);
    const adv     = aiRank - estRank;

    const hasPending  = currentBetAmount > 0;
    const hasPriorCall = bettingHistory.some(h => h.action === 'call');
    const minNeeded   = Math.max(round.lastRaiseAmount, round.minRaise);
    const score       = ai.score;

    // 明显劣势
    if (adv <= -3) {
      if (hasPending) {
        if (Math.ceil(currentBetAmount / 2) <= score * 0.15) return { action: 'half_reveal' };
        return { action: 'fold' };
      }
      if (hasPriorCall) return { action: 'check' };
      return { action: 'bet', amount: minNeeded };
    }

    // 明显优势
    if (adv >= 2) {
      if (hasPending) {
        const raise = Math.min(
          Math.max(minNeeded, Math.floor(minNeeded * 1.5)),
          Math.floor(score * 0.35)
        );
        return { action: 'bet', amount: Math.max(minNeeded, raise) };
      }
      const raise = Math.min(Math.max(minNeeded, Math.floor(score * 0.1)), score);
      return { action: 'bet', amount: raise };
    }

    // 中性或略有优势
    if (hasPending) {
      if (currentBetAmount <= score * 0.4) return { action: 'call' };
      return { action: 'fold' };
    }
    if (hasPriorCall && bettingHistory.length >= 4) return { action: 'check' };
    return { action: 'bet', amount: minNeeded };
  }

  // 根据对手数字牌总和估算其牌型等级（启发式）
  function _estimateRank(sum) {
    if (sum <= 8)  return 7.5;
    if (sum <= 15) return 6;
    if (sum <= 25) return 4.5;
    if (sum <= 40) return 3;
    if (sum <= 50) return 3.5;
    return 2;
  }

  return { decideBuild, makeBettingDecision };
})();
