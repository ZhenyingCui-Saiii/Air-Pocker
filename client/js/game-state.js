'use strict';
window.AirPoker = window.AirPoker || {};

AirPoker.GameState = (() => {
  const C = AirPoker.Constants;

  function createNumberCard(cards, index, faceUp) {
    const ev = AirPoker.HandEvaluator.evaluate(cards);
    return {
      id: index,
      cards,            // 5 张扑克牌
      sum: ev.sum,
      handRank: ev.rank,
      handName: ev.name,
      tiebreakers: ev.tiebreakers,
      isFaceUp: faceUp,
      isPeeked: false,
      isRevealedToOpponent: false,
      isPlayed: false,
      isRevealed: false
    };
  }

  function createPlayer(id, name) {
    return {
      id,
      name,
      score: C.INITIAL_SCORE,
      numberCards: [],
      peekedCount: 0,
      selectedCardIndex: null
    };
  }

  // minRaise 可选：传入时直接使用，否则根据 minBet 计算
  function createRoundState(minBet, firstBettor, minRaise = null) {
    return {
      playerCard: null,
      aiCard: null,
      ante: minBet,
      pot: 0,
      roundBaseBet: minBet,
      minRaise: minRaise !== null ? minRaise : Math.max(1, Math.ceil(minBet / 2)),
      currentBetAmount: 0,
      lastRaiseAmount: 0,
      firstBettor,
      bettorTurn: firstBettor,
      bettingHistory: [],
      settled: false,
      winner: null
    };
  }

  function createState() {
    const level0 = C.CHALLENGE_LEVELS[0];
    return {
      phase: C.PHASES.INIT,
      gameNumber: 0,
      roundNumber: 0,
      player: createPlayer('player', '你'),
      ai: createPlayer('ai', 'AI'),
      firstBettor: 'player',
      gameMinBet: level0.firstRoundBet,
      gameLevelMinBet: level0.firstRoundBet,  // 当前关卡的最低底注下限
      currentGamePot: 0,
      round: createRoundState(level0.firstRoundBet, 'player', level0.firstRoundRaise),
      remainderCards: [],
      gameLog: [],
      gameHistory: [],
      // ── 闯关模式 ──
      challengeLevel: 1,
      levelEntryScore: C.INITIAL_SCORE,   // 进入当前关卡时玩家的积分（重试用）
    };
  }

  return { createState, createNumberCard, createPlayer, createRoundState };
})();
