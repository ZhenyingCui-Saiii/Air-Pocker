'use strict';
window.AirPoker = window.AirPoker || {};

AirPoker.AI = (() => {
  const C = AirPoker.Constants;

  // ─── 出牌选择 ──────────────────────────────────────────────────────

  function selectCard(state) {
    const available = state.ai.numberCards
      .map((card, index) => ({ card, index }))
      .filter(({ card }) => !card.isPlayed);

    if (!available.length) return null;

    const roundsLeft = C.ROUNDS_PER_GAME - state.roundNumber;
    const scoreDiff = state.ai.score - state.player.score;

    // 按牌型等级降序排列，同级则按总和降序
    const byStrength = [...available].sort((a, b) => {
      if (b.card.handRank !== a.card.handRank) return b.card.handRank - a.card.handRank;
      return b.card.sum - a.card.sum;
    });

    // 策略：落后或进入最后回合时出强牌
    if (roundsLeft <= 1 || scoreDiff < -10) {
      return byStrength[0].index;
    }
    if (scoreDiff > 15) {
      // 大幅领先：保留最强牌，出中间强度的牌
      const mid = Math.floor(byStrength.length / 2);
      return byStrength[mid].index;
    }
    // 默认：出当前最强牌
    return byStrength[0].index;
  }

  // ─── 下注决策 ──────────────────────────────────────────────────────

  // 返回 { action, amount? }
  function makeBettingDecision(state) {
    const { round, ai, player } = state;
    const { aiCard, playerCard, bettorTurn, currentBetAmount, bettingHistory } = round;

    const aiRank = aiCard.handRank;
    const estimatedPlayerRank = _estimateRank(playerCard.sum);
    const advantage = aiRank - estimatedPlayerRank; // 正值表示 AI 胜算更大

    const hasPendingRaise = currentBetAmount > 0;
    const hasPriorCall = bettingHistory.some(h => h.action === 'call');
    const minNeeded = Math.max(round.lastRaiseAmount, round.minRaise);
    const aiScore = ai.score;

    // 明显处于劣势
    if (advantage <= -3) {
      if (hasPendingRaise) {
        // 对方追注——选择投降或支付半注开牌
        const halfCost = Math.ceil(currentBetAmount / 2);
        if (halfCost <= aiScore * 0.15) return { action: 'half_reveal' };
        return { action: 'fold' };
      }
      // 无待响应追注——能停就停，否则最低追注
      if (hasPriorCall) return { action: 'check' };
      return { action: 'bet', amount: minNeeded };
    }

    // 明显处于优势
    if (advantage >= 2) {
      if (hasPendingRaise) {
        // 激进反追
        const raise = Math.min(
          Math.max(minNeeded, Math.floor(minNeeded * 1.5)),
          Math.floor(aiScore * 0.35)
        );
        return { action: 'bet', amount: Math.max(minNeeded, raise) };
      }
      // 无待响应追注——主动追注榨取价值
      const raise = Math.min(Math.max(minNeeded, Math.floor(aiScore * 0.1)), aiScore);
      return { action: 'bet', amount: raise };
    }

    // 局势中性 / 略有优势
    if (hasPendingRaise) {
      // 追注合理则跟注，否则投降
      if (currentBetAmount <= aiScore * 0.4) return { action: 'call' };
      return { action: 'fold' };
    }
    // 无待响应追注
    if (hasPriorCall && bettingHistory.length >= 4) return { action: 'check' };
    if (!hasPriorCall && bettingHistory.length >= 3) return { action: 'bet', amount: minNeeded };
    return { action: 'bet', amount: minNeeded };
  }

  // 查看决策：AI 总是查看自己的暗牌
  function decidePeeks(state) {
    return state.ai.numberCards
      .map((card, i) => ({ card, i }))
      .filter(({ card }) => !card.isPeeked)
      .slice(0, C.PEEK_LIMIT)
      .map(({ i }) => i);
  }

  // ─── 辅助函数 ──────────────────────────────────────────────────────

  // 仅凭可见总和粗略估算对手牌型等级
  function _estimateRank(sum) {
    // 这些是启发式中间值；策略的核心正是这种不确定性
    if (sum <= 8)  return 7.5; // 小总和 = 多张 A，大概率四条或更好
    if (sum <= 15) return 6;
    if (sum <= 25) return 4.5;
    if (sum <= 40) return 3;
    if (sum <= 50) return 3.5; // 高总和也可能是皇家/同花顺
    return 2;
  }

  return { selectCard, makeBettingDecision, decidePeeks };
})();
