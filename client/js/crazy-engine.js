'use strict';
window.AirPoker = window.AirPoker || {};

AirPoker.CrazyEngine = (() => {
  const C = AirPoker.Constants;
  const { create, shuffle } = AirPoker.Deck;
  const { evaluate, compare } = AirPoker.HandEvaluator;

  const INIT_HAND   = 10;   // 初始发牌数
  const DEAL_EACH   = 5;    // 每回合后补发数
  const ROUNDS      = C.ROUNDS_PER_GAME; // 5

  let state = null;

  // ─── 日志 ──────────────────────────────────────────────────────────
  function _log(key, vars = {}) {
    state.gameLog.push({ time: new Date().toLocaleTimeString(), key, vars });
    if (state.gameLog.length > 100) state.gameLog.shift();
  }

  // ─── 内部构建辅助 ──────────────────────────────────────────────────

  // 从 5 张扑克牌生成数字牌对象
  function _buildCard(cards) {
    const ev = evaluate(cards);
    return {
      cards,
      sum: cards.reduce((s, c) => s + C.CARD_VALUES[c.rank], 0),
      handRank: ev.rank,
      handName: ev.name,
      tiebreakers: ev.tiebreakers,
    };
  }

  function _createPlayer(id, name) {
    return {
      id, name,
      score: C.INITIAL_SCORE,
      hand: [],             // 当前手牌（原始扑克牌数组）
      selectedIndices: [],  // 已选牌的下标（最多 5 个）
      builtCard: null,      // 本轮确认后生成的数字牌
      selectionDone: false, // 是否已确认选牌
    };
  }

  function _createRoundState(minBet, firstBettor) {
    return {
      playerCard: null,
      aiCard: null,
      ante: minBet,
      pot: 0,
      roundBaseBet: minBet,
      minRaise: Math.max(1, Math.ceil(minBet / 2)),
      currentBetAmount: 0,
      lastRaiseAmount: 0,
      firstBettor,
      bettorTurn: firstBettor,
      bettingHistory: [],
      settled: false,
      winner: null,
    };
  }

  // ─── 公开 API ──────────────────────────────────────────────────────

  function getState() { return state; }

  function init() {
    const level0 = C.CHALLENGE_LEVELS[0];
    state = {
      phase: C.PHASES.INIT,
      mode: 'crazy',
      gameNumber: 0,
      roundNumber: 0,
      player: _createPlayer('player', '你'),
      ai: _createPlayer('ai', 'AI'),
      firstBettor: 'player',
      gameMinBet: level0.firstRoundBet,
      gameLevelMinBet: level0.firstRoundBet,
      currentGamePot: 0,
      round: { ..._createRoundState(level0.firstRoundBet, 'player'), minRaise: level0.firstRoundRaise },
      deck: [],
      remainderCards: [],
      gameLog: [],
      gameHistory: [],
      challengeLevel: 1,
      levelEntryScore: C.INITIAL_SCORE,
    };
    _log('logWelcome');
    return state;
  }

  // 开始新一局：洗牌并向双方各发 10 张牌
  function startNewGame() {
    state.gameNumber++;
    state.roundNumber = 1;
    state.currentGamePot = 0;
    if (state.gameNumber === 1) state.levelEntryScore = state.player.score;
    state.remainderCards = [];

    for (const p of [state.player, state.ai]) {
      p.hand = [];
      p.selectedIndices = [];
      p.builtCard = null;
      p.selectionDone = false;
    }

    const deck = shuffle(create());
    // 标记所有初始牌为"新牌"，用于动画
    state.player.hand = deck.slice(0, INIT_HAND).map(c => ({ ...c, _isNew: true }));
    state.ai.hand     = deck.slice(INIT_HAND, INIT_HAND * 2).map(c => ({ ...c, _isNew: true }));
    state.deck = deck.slice(INIT_HAND * 2);

    _resetRound();
    state.phase = 'card_build';
    _log('logGameStart', { n: state.gameNumber, minBet: state.gameMinBet });
    return state;
  }

  function _resetRound() {
    // 每关第一回合使用固定追注额，后续回合用标准公式
    const isFirstRound = state.roundNumber === 1;
    const minRaise = isFirstRound
      ? Math.max(1, Math.floor(state.gameMinBet / C.INITIAL_MIN_RAISE_FACTOR))
      : Math.max(1, Math.ceil(state.gameMinBet / 2));
    state.round = { ..._createRoundState(state.gameMinBet, state.firstBettor), minRaise };
    state.player.selectedIndices = [];
    state.ai.selectedIndices = [];
    state.player.builtCard = null;
    state.ai.builtCard = null;
    state.player.selectionDone = false;
    state.ai.selectionDone = false;
  }

  // ─── 选牌阶段 ──────────────────────────────────────────────────────

  // 切换玩家手中某张牌的选中状态
  function toggleCardSelection(playerId, cardIndex) {
    const player = state[playerId];
    if (player.selectionDone) return { success: false, reason: '已确认选牌' };

    const sel = player.selectedIndices;
    const pos = sel.indexOf(cardIndex);

    if (pos !== -1) {
      // 取消选中
      player.selectedIndices = sel.filter(i => i !== cardIndex);
      return { success: true, action: 'deselected', count: player.selectedIndices.length };
    }
    if (sel.length >= 5) return { success: false, reason: 'max5' };
    player.selectedIndices = [...sel, cardIndex];
    return { success: true, action: 'selected', count: player.selectedIndices.length };
  }

  // 确认选牌：生成数字牌，更新手牌（只保留未选的 5 张）
  function confirmBuild(playerId) {
    const player = state[playerId];
    if (player.selectedIndices.length !== 5) return { success: false, reason: 'need5' };
    if (player.selectionDone) return { success: false, reason: '已确认' };

    const sorted = [...player.selectedIndices].sort((a, b) => a - b);
    const selectedCards = sorted.map(i => player.hand[i]);
    player.builtCard = _buildCard(selectedCards);
    player.selectionDone = true;

    // 保留未选的牌（下一回合保留牌，清除 _isNew 标记）
    player.hand = player.hand
      .filter((_, i) => !player.selectedIndices.includes(i))
      .map(c => ({ ...c, _isNew: false }));
    player.selectedIndices = [];

    if (playerId === 'player') {
      _log('logCrazyBuild', { handRank: player.builtCard.handRank, sum: player.builtCard.sum, cards: player.builtCard.cards });
    }
    return { success: true, card: player.builtCard };
  }

  // 双方均已确认选牌后，缴纳底注并进入下注阶段
  function startBetting() {
    if (!state.player.selectionDone || !state.ai.selectionDone) return { success: false };

    state.round.playerCard = state.player.builtCard;
    state.round.aiCard = state.ai.builtCard;

    const ante = state.round.ante;
    const pAnte = Math.min(ante, state.player.score);
    const aAnte = Math.min(ante, state.ai.score);
    state.player.score -= pAnte;
    state.ai.score -= aAnte;
    state.round.pot += pAnte + aAnte;
    state.round.bettingHistory.push({ player: 'both', action: 'ante', amount: ante });

    state.phase = C.PHASES.BETTING;
    _log('logCardConfirm', {
      pSum: state.round.playerCard.sum,
      aSum: state.round.aiCard.sum,
      ante, pot: state.round.pot
    });
    return { success: true };
  }

  // ─── 下注阶段（逻辑与经典模式完全一致）────────────────────────────

  function placeBet(playerId, amount) {
    if (state.round.bettorTurn !== playerId) return { success: false };
    const player = state[playerId];
    const minNeeded = Math.max(state.round.lastRaiseAmount, state.round.minRaise);
    if (amount < minNeeded) return { success: false, reason: `追加下注不得低于 ${minNeeded}` };
    const actual = Math.min(amount, player.score);
    if (actual <= 0) return { success: false, reason: '积分不足' };

    player.score -= actual;
    state.round.pot += actual;
    state.round.currentBetAmount = actual;
    state.round.lastRaiseAmount = actual;
    state.round.bettingHistory.push({ player: playerId, action: 'bet', amount: actual });
    state.round.bettorTurn = _opp(playerId);
    _log('logBet', { playerId, amount: actual, pot: state.round.pot });
    return { success: true, amount: actual };
  }

  function callBet(playerId) {
    if (state.round.bettorTurn !== playerId) return { success: false };
    const player = state[playerId];
    const actual = Math.min(state.round.currentBetAmount, player.score);
    player.score -= actual;
    state.round.pot += actual;
    state.round.currentBetAmount = 0;
    state.round.bettingHistory.push({ player: playerId, action: 'call', amount: actual });
    state.round.bettorTurn = _opp(playerId);
    _log('logCall', { playerId, amount: actual, pot: state.round.pot });
    return { success: true };
  }

  function stopBetting(playerId) {
    if (state.round.currentBetAmount !== 0) return { success: false };
    state.round.bettingHistory.push({ player: playerId, action: 'check', amount: 0 });
    _log('logCheck', { playerId });
    return _resolveRound();
  }

  function fold(playerId) {
    const winner = _opp(playerId);
    state.round.bettingHistory.push({ player: playerId, action: 'fold', amount: 0 });
    state[winner].score += state.round.pot;
    state.round.winner = winner;
    state.round.settled = true;
    _log('logFold', { playerId, winnerId: winner, pot: state.round.pot });
    _postRound();
    return { success: true, winner };
  }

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

    const winner = result > 0 ? 'player' : result < 0 ? 'ai' : 'tie';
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
    _postRound();
    return { success: true, winner };
  }

  // 狂热模式：回合结束不公开对手牌型构成
  function _postRound() {
    state.currentGamePot += state.round.pot;
    state.gameMinBet = Math.max(state.gameLevelMinBet, Math.ceil(state.round.pot / 2));
  }

  function finalizeRound() {
    state.phase = C.PHASES.ROUND_RESULT;
  }

  // ─── 回合间：补牌并开始下一回合 ────────────────────────────────────

  // 结算弹窗关闭后调用：向双方补发 5 张牌（若牌库充足），然后进入下一回合
  function advanceToNextRound() {
    if (isMatchOver()) return state;

    // 判断是否需要补牌（回合 1-3 结束后补牌）
    const canDeal = state.deck.length >= DEAL_EACH * 2;
    if (canDeal) {
      const newP = state.deck.slice(0, DEAL_EACH).map(c => ({ ...c, _isNew: true }));
      const newA = state.deck.slice(DEAL_EACH, DEAL_EACH * 2).map(c => ({ ...c, _isNew: true }));
      state.player.hand = [...state.player.hand, ...newP];
      state.ai.hand     = [...state.ai.hand, ...newA];
      state.deck = state.deck.slice(DEAL_EACH * 2);
      _log('logCrazyNewDeal');

      // 补牌后若牌库只剩 ≤2 张，将其设为公示余牌
      if (state.deck.length > 0 && state.deck.length <= 2) {
        state.remainderCards = [...state.deck];
        state.deck = [];
        _log('logCrazyRemainderReveal');
      }
    } else {
      _log('logCrazyNoMoreDeal');
    }

    // 推进回合
    state.roundNumber++;
    _resetRound();
    _log('logRoundStart', { n: state.roundNumber });

    // 最终回合（5 回合）：手中恰好 5 张，全部预选
    if (state.player.hand.length === 5) {
      state.player.selectedIndices = [0, 1, 2, 3, 4];
    }
    if (state.ai.hand.length === 5) {
      state.ai.selectedIndices = [0, 1, 2, 3, 4];
    }

    state.phase = 'card_build';
    return state;
  }

  // ─── 局结束 ────────────────────────────────────────────────────────

  function isGameOver() { return state.roundNumber >= ROUNDS; }

  function endGame() {
    state.phase = C.PHASES.GAME_RESULT;

    const gameWinner = state.player.score > state.ai.score ? 'player'
      : state.ai.score > state.player.score ? 'ai' : 'tie';

    state.gameHistory.push({
      gameNumber: state.gameNumber,
      winner: gameWinner,
      playerScore: state.player.score,
      aiScore: state.ai.score,
      gamePot: state.currentGamePot,
    });

    state.firstBettor = _opp(state.firstBettor);
    _log('logGameEnd', { n: state.gameNumber, winner: gameWinner, minBet: state.gameMinBet });
    return gameWinner;
  }

  function isMatchOver() { return state.player.score <= 0 || state.ai.score <= 0; }

  function checkMatchOverAfterScore() {
    if (!isMatchOver()) return false;
    if (!state.round.settled) {
      const winner = state.player.score > 0 ? 'player' : 'ai';
      state.round.winner = winner;
      state.round.settled = true;
      state[winner].score += state.round.pot;
      state.round.pot = 0;
      _postRound();
    }
    finalizeRound();
    _log('logMatchOver');
    return true;
  }

  function canStopBetting() {
    return state.round.bettingHistory.some(h => h.action === 'call');
  }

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

  // 组牌阶段超时惩罚：从玩家积分扣除（直接损失，不进入底池）
  function applyBuildTimerPenalty() {
    const penalty = Math.max(1, Math.floor(state.gameMinBet / C.INITIAL_MIN_RAISE_FACTOR));
    const actual = Math.min(penalty, state.player.score);
    if (actual <= 0) return { continues: false, amount: 0 };
    state.player.score -= actual;
    _log('logTimerPenalty', { amount: actual, score: state.player.score });
    return { continues: state.player.score > 0, amount: actual };
  }

  function _opp(id) { return id === 'player' ? 'ai' : 'player'; }

  // ─── 闯关模式 ──────────────────────────────────────────────────────

  function getChallengeLevel()  { return state.challengeLevel; }
  function isLastChallengeLevel() { return state.challengeLevel >= C.CHALLENGE_LEVELS.length; }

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

  function retryCurrentLevel() {
    const cfg = C.CHALLENGE_LEVELS[state.challengeLevel - 1];
    state.player.score    = state.levelEntryScore;
    state.ai.score        = cfg.aiScore;
    state.gameMinBet      = cfg.firstRoundBet;
    state.gameLevelMinBet = cfg.firstRoundBet;
    state.firstBettor     = 'player';
  }

  return {
    getState, init, startNewGame,
    toggleCardSelection, confirmBuild, startBetting,
    placeBet, callBet, stopBetting, fold, halfReveal, showCardsAndResolve,
    finalizeRound, advanceToNextRound,
    isGameOver, endGame, isMatchOver, checkMatchOverAfterScore,
    canStopBetting, applyTimerPenalty,
    getChallengeLevel, isLastChallengeLevel, advanceToNextLevel, retryCurrentLevel,
    applyBuildTimerPenalty,
  };
})();
