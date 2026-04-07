'use strict';
window.AirPoker = window.AirPoker || {};

AirPoker.HandEvaluator = (() => {
  const { HAND_RANKS, HAND_NAMES, RANK_VALUES, CARD_VALUES } = AirPoker.Constants;

  function getSum(cards) {
    return cards.reduce((s, c) => s + c.value, 0);
  }

  function getRankCounts(cards) {
    const counts = {};
    for (const c of cards) counts[c.rank] = (counts[c.rank] || 0) + 1;
    return counts;
  }

  function isFlush(cards) {
    return cards.every(c => c.suit === cards[0].suit);
  }

  // 返回按 RANK_VALUES 升序排列的点数数组（A=14）
  function getSortedRankValues(cards) {
    return cards.map(c => RANK_VALUES[c.rank]).sort((a, b) => a - b);
  }

  function isStraight(cards) {
    const vals = getSortedRankValues(cards);
    const unique = [...new Set(vals)];
    if (unique.length !== 5) return false;
    if (vals[4] - vals[0] === 4) return true;
    // 钢轮顺子 A-2-3-4-5
    if (vals[4] === 14 && vals[0] === 2 && vals[1] === 3 && vals[2] === 4 && vals[3] === 5) return true;
    return false;
  }

  function isRoyalStraight(cards) {
    const vals = new Set(cards.map(c => RANK_VALUES[c.rank]));
    return [10, 11, 12, 13, 14].every(v => vals.has(v));
  }

  // 返回顺子的最高牌点数（钢轮顺子返回 5）
  function straightHighCard(cards) {
    const vals = getSortedRankValues(cards);
    if (vals[4] === 14 && vals[0] === 2 && vals[1] === 3 && vals[2] === 4 && vals[3] === 5) return 5;
    return vals[4];
  }

  function evaluate(cards) {
    const sum = getSum(cards);
    const counts = getRankCounts(cards);
    const countValues = Object.values(counts).sort((a, b) => b - a);
    const flush  = isFlush(cards);
    const straight = isStraight(cards);
    const royal  = flush && isRoyalStraight(cards);

    // 分组排序：出现次数多的优先，次数相同时点数大的优先
    // 确保所有平局比较数组的顺序正确：对子/三条/四条在前，散牌从大到小
    const grouped = Object.entries(counts)
      .map(([r, cnt]) => ({ val: RANK_VALUES[r], cnt }))
      .sort((a, b) => b.cnt - a.cnt || b.val - a.val);

    // 所有牌点数降序排列（用于同花和高牌的平局比较）
    const sortedDesc = getSortedRankValues(cards).reverse();

    let rank;
    let tiebreakers; // 同牌型时用于字典序比较的数组

    if (royal) {
      rank = HAND_RANKS.ROYAL_FLUSH;
      tiebreakers = [14]; // 皇家同花顺之间永远平局
    } else if (flush && straight) {
      rank = HAND_RANKS.STRAIGHT_FLUSH;
      tiebreakers = [straightHighCard(cards)];
    } else if (countValues[0] === 4) {
      rank = HAND_RANKS.FOUR_OF_A_KIND;
      tiebreakers = grouped.map(g => g.val); // [四条点数, 散牌]
    } else if (countValues[0] === 3 && countValues[1] === 2) {
      rank = HAND_RANKS.FULL_HOUSE;
      tiebreakers = grouped.map(g => g.val); // [三条点数, 对子点数]
    } else if (flush) {
      rank = HAND_RANKS.FLUSH;
      tiebreakers = sortedDesc; // 比较全部 5 张牌，从大到小
    } else if (straight) {
      rank = HAND_RANKS.STRAIGHT;
      tiebreakers = [straightHighCard(cards)];
    } else if (countValues[0] === 3) {
      rank = HAND_RANKS.THREE_OF_A_KIND;
      tiebreakers = grouped.map(g => g.val); // [三条点数, 散牌1, 散牌2]
    } else if (countValues[0] === 2 && countValues[1] === 2) {
      rank = HAND_RANKS.TWO_PAIR;
      tiebreakers = grouped.map(g => g.val); // [大对子点数, 小对子点数, 散牌]
    } else if (countValues[0] === 2) {
      rank = HAND_RANKS.ONE_PAIR;
      tiebreakers = grouped.map(g => g.val); // [对子点数, 散牌1, 散牌2, 散牌3]
    } else {
      rank = HAND_RANKS.HIGH_CARD;
      tiebreakers = sortedDesc; // 比较全部 5 张牌从大到小（A=14 大于 J=11）
    }

    return { rank, name: HAND_NAMES[rank], sum, tiebreakers };
  }

  // 比较两手牌：手1胜返回 +1，手2胜返回 -1，平局返回 0
  function compare(eval1, eval2) {
    // 1. 先比较牌型等级
    if (eval1.rank !== eval2.rank) return eval1.rank > eval2.rank ? 1 : -1;

    // 2. 牌型相同：按德州扑克规则做字典序平局比较
    const tb1 = eval1.tiebreakers || [];
    const tb2 = eval2.tiebreakers || [];
    for (let i = 0; i < Math.max(tb1.length, tb2.length); i++) {
      const v1 = tb1[i] ?? 0;
      const v2 = tb2[i] ?? 0;
      if (v1 !== v2) return v1 > v2 ? 1 : -1;
    }
    return 0; // 真正平局
  }

  return { evaluate, compare, getSum };
})();
