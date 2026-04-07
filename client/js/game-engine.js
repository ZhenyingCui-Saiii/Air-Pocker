'use strict';
window.AirPoker = window.AirPoker || {};

AirPoker.GameEngine = (() => {
  const C = AirPoker.Constants;
  const { createState, createNumberCard, createRoundState } = AirPoker.GameState;
  const { create, shuffle, dealHands } = AirPoker.Deck;
  const { evaluate, compare } = AirPoker.HandEvaluator;

  let state = null;

  function getState() { return state; }

  function init() {
    state = createState();
    _log('logWelcome');
    return state;
  }

  // 日志存储结构化数据 { time, key, vars }，由 renderer 在当前语言下格式化
  function _log(key, vars = {}) {
    state.gameLog.push({ time: new Date().toLocaleTimeString(), key, vars });
    if (state.gameLog.length > 100) state.gameLog.shift();
  }

  // ─── 游戏生命周期 ──────────────────────────────────────────────────

  function startNewGame() {
    state.gameNumber++;
    state.roundNumber = 0;
    state.currentGamePot = 0;
    state.phase = C.PHASES.PEEK;
    // 第一局时记录进关积分（后续由 advanceToNextLevel / retryCurrentLevel 维护）
    if (state.gameNumber === 1) state.levelEntryScore = state.player.score;

    // 重置每局玩家状态
    for (const p of [state.player, state.ai]) {
      p.peekedCount = 0;
      p.selectedCardIndex = null;
    }

    // 发牌（52 张中取 50 张）
    const deck = shuffle(create());
    const playerHands = dealHands(deck, C.ROUNDS_PER_GAME, 0);
    const aiHands = dealHands(deck, C.ROUNDS_PER_GAME, C.ROUNDS_PER_GAME * 5);

    state.player.numberCards = playerHands.map((cards, i) =>
      createNumberCard(cards, i, i < C.FACE_UP_COUNT)
    );
    state.ai.numberCards = aiHands.map((cards, i) =>
      createNumberCard(cards, i, i < C.FACE_UP_COUNT)
    );

    // 52 张发出 50 张后，剩余 2 张作为公示余牌
    state.remainderCards = deck.slice(C.ROUNDS_PER_GAME * 5 * 2);

    _resetRound();
    _log('logGameStart', { n: state.gameNumber, minBet: state.gameMinBet });
    return state;
  }

  function _resetRound() {
    // 每关第一回合使用固定追注额，后续回合用标准公式
    const isFirstRound = state.roundNumber === 1;
    const minRaise = isFirstRound
      ? Math.max(1, Math.floor(state.gameMinBet / C.INITIAL_MIN_RAISE_FACTOR))
      : null;
    state.round = createRoundState(state.gameMinBet, state.firstBettor, minRaise);
  }

  // ─── 查看阶段 ──────────────────────────────────────────────────────

  function peekCard(playerId, cardIndex) {
    const player = state[playerId];
    if (player.peekedCount >= C.PEEK_LIMIT) return { success: false, reason: '已达到查看上限' };
    const card = player.numberCards[cardIndex];
    if (!card) return { success: false, reason: '无效牌' };
    if (card.isPeeked) return { success: false, reason: '已查看过' };
    card.isPeeked = true;
    player.peekedCount++;
    if (playerId === 'player') {
      _log('logPeek', { sum: card.sum, handRank: card.handRank });
    }
    return { success: true, card };
  }

  // ─── 回合流程 ──────────────────────────────────────────────────────

  function startRound() {
    state.roundNumber++;
    state.phase = C.PHASES.CARD_SELECT;
    state.player.selectedCardIndex = null;
    state.ai.selectedCardIndex = null;
    _resetRound();
    _log('logRoundStart', { n: state.roundNumber });
    return state;
  }

  function selectCard(playerId, cardIndex) {
    const player = state[playerId];
    const card = player.numberCards[cardIndex];
    if (!card || card.isPlayed) return { success: false, reason: '无效或已出过的牌' };
    player.selectedCardIndex = cardIndex;
    return { success: true };
  }

  // 双方均已选牌后调用；切换至下注阶段，并自动缴纳底注
  function confirmCardSelections() {
    if (state.player.selectedCardIndex === null || state.ai.selectedCardIndex === null) {
      return { success: false };
    }
    const playerCard = state.player.numberCards[state.player.selectedCardIndex];
    const aiCard = state.ai.numberCards[state.ai.selectedCardIndex];

    playerCard.isPlayed = true;
    aiCard.isPlayed = true;

    state.round.playerCard = playerCard;
    state.round.aiCard = aiCard;

    // 缴纳底注 — 双方各投入 roundBaseBet
    const ante = state.round.ante;
    const playerAnte = Math.min(ante, state.player.score);
    const aiAnte     = Math.min(ante, state.ai.score);
    state.player.score -= playerAnte;
    state.ai.score     -= aiAnte;
    state.round.pot    += playerAnte + aiAnte;
    state.round.bettingHistory.push({ player: 'both', action: 'ante', amount: ante });

    state.phase = C.PHASES.BETTING;
    _log('logCardConfirm', { pSum: playerCard.sum, aSum: aiCard.sum, ante, pot: state.round.pot });
    return { success: true };
  }

  // ─── 下注 ──────────────────────────────────────────────────────────

  // amount = 追注金额（底注之外的额外下注）
  // 最低追注 = Math.max(lastRaiseAmount, minRaise)
  function placeBet(playerId, amount) {
    if (state.round.bettorTurn !== playerId) return { success: false };
    const player = state[playerId];
    const { lastRaiseAmount, minRaise } = state.round;
    const minNeeded = Math.max(lastRaiseAmount, minRaise);

    if (amount < minNeeded) return { success: false, reason: `追加下注不得低于 ${minNeeded}` };
    const actual = Math.min(amount, player.score);
    if (actual <= 0) return { success: false, reason: '积分不足' };

    player.score -= actual;
    state.round.pot += actual;
    state.round.currentBetAmount = actual; // 对方需要跟注的待响应金额
    state.round.lastRaiseAmount = actual;  // 下次追注的最低值
    state.round.bettingHistory.push({ player: playerId, action: 'bet', amount: actual });
    state.round.bettorTurn = _opponent(playerId);

    _log('logBet', { playerId, amount: actual, pot: state.round.pot });
    return { success: true, amount: actual };
  }

  function callBet(playerId) {
    if (state.round.bettorTurn !== playerId) return { success: false };
    const player = state[playerId];
    const actual = Math.min(state.round.currentBetAmount, player.score);

    player.score -= actual;
    state.round.pot += actual;
    state.round.currentBetAmount = 0; // 跟注后无待响应金额
    // lastRaiseAmount 不变——保持后续追注的最低限制
    state.round.bettingHistory.push({ player: playerId, action: 'call', amount: actual });
    state.round.bettorTurn = _opponent(playerId);

    _log('logCall', { playerId, amount: actual, pot: state.round.pot });
    return { success: true };
  }

  function stopBetting(playerId) {
    // 仅当无待响应追注时有效
    if (state.round.currentBetAmount !== 0) return { success: false, reason: '当前有待跟注，无法停止' };
    state.round.bettingHistory.push({ player: playerId, action: 'check', amount: 0 });
    _log('logCheck', { playerId });
    return _resolveRound();
  }

  function fold(playerId) {
    const winner = _opponent(playerId);
    state.round.bettingHistory.push({ player: playerId, action: 'fold', amount: 0 });
    state[winner].score += state.round.pot;
    state.round.winner = winner;
    state.round.settled = true;
    _log('logFold', { playerId, winnerId: winner, pot: state.round.pot });
    _postRoundReveal();
    return { success: true, winner };
  }

  // 立即开牌：'allin' 押上全部积分；'normal' 跟注当前待响应金额（若有）
  function showCardsAndResolve(playerId, type) {
    if (state.round.bettorTurn !== playerId) return { success: false, reason: '不是你的回合' };

    if (type === 'allin') {
      const amount = state[playerId].score;
      state[playerId].score = 0;
      state.round.pot += amount;
      state.round.bettingHistory.push({ player: playerId, action: 'allin', amount });
      _log('logAllin', { playerId, amount });
      return _resolveRound();
    }

    if (type === 'normal') {
      const needed = state.round.currentBetAmount;
      if (needed > 0 && needed > state[playerId].score) {
        return { success: false, reason: 'insufficient', needed, have: state[playerId].score };
      }
      if (needed > 0) {
        state[playerId].score -= needed;
        state.round.pot += needed;
        state.round.currentBetAmount = 0;
        state.round.bettingHistory.push({ player: playerId, action: 'call', amount: needed });
        _log('logShowCall', { playerId, amount: needed });
      } else {
        state.round.bettingHistory.push({ player: playerId, action: 'check', amount: 0 });
        _log('logShowFree', { playerId });
      }
      return _resolveRound();
    }

    return { success: false };
  }

  function halfReveal(playerId) {
    // 响应方支付上次追注的一半（若无追注则为 minRaise 的一半）
    const base = state.round.currentBetAmount > 0 ? state.round.currentBetAmount : state.round.minRaise;
    const half = Math.max(1, Math.ceil(base / 2));
    const actual = Math.min(half, state[playerId].score);
    state[playerId].score -= actual;
    state.round.pot += actual;
    state.round.bettingHistory.push({ player: playerId, action: 'half_reveal', amount: actual });
    _log('logHalfReveal', { playerId, amount: actual });
    return _resolveRound();
  }

  function _resolveRound() {
    const { playerCard, aiCard } = state.round;
    const result = compare(
      { rank: playerCard.handRank, tiebreakers: playerCard.tiebreakers },
      { rank: aiCard.handRank, tiebreakers: aiCard.tiebreakers }
    );

    let winner;
    if (result > 0) winner = 'player';
    else if (result < 0) winner = 'ai';
    else winner = 'tie';

    state.round.winner = winner;
    state.round.settled = true;

    if (winner === 'tie') {
      const half = Math.floor(state.round.pot / 2);
      state.player.score += half;
      state.ai.score += state.round.pot - half;
    } else {
      state[winner].score += state.round.pot;
    }

    _log('logResolve', {
      pSum: playerCard.sum, pRank: playerCard.handRank, pCards: playerCard.cards,
      aSum: aiCard.sum,     aRank: aiCard.handRank,
      winner
    });

    _postRoundReveal();
    return { success: true, winner };
  }

  function _postRoundReveal() {
    const { winner, playerCard, aiCard, pot } = state.round;
    state.currentGamePot += pot;

    // 败者可以查看对手（获胜方）的牌型构成
    if (winner === 'ai')     aiCard.isRevealedToOpponent = true;    // 玩家败 → 可查看 AI 的牌
    if (winner === 'player') playerCard.isRevealedToOpponent = true; // AI 败 → 内部标记

    // 下一回合底注 = 本回合底池 / 2（不低于当前关卡最低底注）
    state.gameMinBet = Math.max(state.gameLevelMinBet, Math.ceil(pot / 2));
  }

  // ─── 回合 / 局结束 ─────────────────────────────────────────────────

  function finalizeRound() {
    state.phase = C.PHASES.ROUND_RESULT;
    state.player.selectedCardIndex = null;
    state.ai.selectedCardIndex = null;
  }

  function isGameOver() {
    return state.roundNumber >= C.ROUNDS_PER_GAME;
  }

  function endGame() {
    state.phase = C.PHASES.GAME_RESULT;

    // 局结束后向双方公开所有牌的构成
    for (const nc of [...state.player.numberCards, ...state.ai.numberCards]) {
      nc.isRevealed = true;
    }

    const gameWinner = state.player.score > state.ai.score ? 'player'
      : state.ai.score > state.player.score ? 'ai' : 'tie';

    state.gameHistory.push({
      gameNumber: state.gameNumber,
      winner: gameWinner,
      playerScore: state.player.score,
      aiScore: state.ai.score,
      gamePot: state.currentGamePot
    });

    // 准备下一局：交换先手方；gameMinBet 已在回合中更新
    state.firstBettor = _opponent(state.firstBettor);

    _log('logGameEnd', { n: state.gameNumber, winner: gameWinner, minBet: state.gameMinBet });
    return gameWinner;
  }

  function isMatchOver() {
    return state.player.score <= 0 || state.ai.score <= 0;
  }

  // 任意积分变动后调用；积分归零时返回 true 表示比赛结束
  function checkMatchOverAfterScore() {
    if (!isMatchOver()) return false;
    // 立即强制结束游戏
    if (!state.round.settled) {
      // 回合未通过正常流程结算——将底池归给仍有积分的一方
      const winner = state.player.score > 0 ? 'player' : 'ai';
      state.round.winner = winner;
      state.round.settled = true;
      state[winner].score += state.round.pot;
      state.round.pot = 0;
      _postRoundReveal();
    }
    finalizeRound();
    _log('logMatchOver');
    return true;
  }

  // ─── 辅助函数 ──────────────────────────────────────────────────────

  function _opponent(id) { return id === 'player' ? 'ai' : 'player'; }

  // 先手方能否"停止追注"：至少有一次跟注记录后才可停止
  function canStopBetting() {
    return state.round.bettingHistory.some(h => h.action === 'call');
  }

  // 超时后每秒调用一次；从玩家积分中扣除 minRaise
  // 玩家仍有积分返回 true；积分耗尽触发自动投降返回 false
  function applyTimerPenalty() {
    const penalty = state.round.minRaise;
    const actual = Math.min(penalty, state.player.score);
    state.player.score -= actual;
    state.round.pot += actual;
    state.round.bettingHistory.push({ player: 'player', action: 'timer_penalty', amount: actual });
    _log('logTimerPenalty', { amount: actual, score: state.player.score });
    if (state.player.score <= 0) {
      fold('player');
      return false;
    }
    return true;
  }

  // ─── 闯关模式 ──────────────────────────────────────────────────────

  function getChallengeLevel()  { return state.challengeLevel; }
  function isLastChallengeLevel() { return state.challengeLevel >= C.CHALLENGE_LEVELS.length; }

  // 晋升到下一关：保留玩家积分，重置 AI 为下一关积分
  function advanceToNextLevel() {
    if (isLastChallengeLevel()) return;
    state.challengeLevel++;
    const cfg = C.CHALLENGE_LEVELS[state.challengeLevel - 1];
    state.ai.score        = cfg.aiScore;
    state.gameMinBet      = cfg.firstRoundBet;
    state.gameLevelMinBet = cfg.firstRoundBet;
    state.levelEntryScore = state.player.score;
    state.firstBettor     = 'player';
  }

  // 重试当前关：恢复玩家进关时的积分，重置 AI 积分
  function retryCurrentLevel() {
    const cfg = C.CHALLENGE_LEVELS[state.challengeLevel - 1];
    state.player.score    = state.levelEntryScore;
    state.ai.score        = cfg.aiScore;
    state.gameMinBet      = cfg.firstRoundBet;
    state.gameLevelMinBet = cfg.firstRoundBet;
    state.firstBettor     = 'player';
  }

  return {
    getState, init, startNewGame, peekCard,
    startRound, selectCard, confirmCardSelections,
    placeBet, callBet, stopBetting, fold, halfReveal, showCardsAndResolve,
    finalizeRound, isGameOver, endGame, isMatchOver,
    canStopBetting, applyTimerPenalty, checkMatchOverAfterScore,
    getChallengeLevel, isLastChallengeLevel, advanceToNextLevel, retryCurrentLevel,
  };
})();
