'use strict';
window.AirPoker = window.AirPoker || {};

AirPoker.CrazyEventHandlers = (() => {
  const E   = AirPoker.CrazyEngine;
  const AI  = AirPoker.CrazyAI;
  const R   = AirPoker.CrazyRenderer;
  const C   = AirPoker.Constants;
  const I   = AirPoker.I18n;

  const AI_DELAY_MS = 900;
  const BUILD_TIMER_SECONDS = 20;

  // ─── 下注计时器 ────────────────────────────────────────────────────
  let _timerInterval    = null;
  let _timerSecondsLeft = 0;
  let _timerPenaltyActive = false;

  // ─── 组牌计时器 ────────────────────────────────────────────────────
  let _buildTimerInterval    = null;
  let _buildTimerSecondsLeft = 0;
  let _buildTimerPenaltyActive = false;
  let _aiBuildTimeout = null;

  function _startBetTimer() {
    _stopBetTimer();
    _timerSecondsLeft   = C.BET_TIMER_SECONDS;
    _timerPenaltyActive = false;

    const wrapper = document.getElementById('timer-wrapper');
    if (wrapper) wrapper.style.display = 'block';
    _updateTimerDisplay();

    _timerInterval = setInterval(() => {
      _timerSecondsLeft--;
      if (_timerSecondsLeft > 0) { _updateTimerDisplay(); return; }
      if (!_timerPenaltyActive) { _timerPenaltyActive = true; _timerSecondsLeft = 0; }

      const state = E.getState();
      if (state.phase !== C.PHASES.BETTING || state.round.settled || state.round.bettorTurn !== 'player') {
        _stopBetTimer(); return;
      }
      const continues = E.applyTimerPenalty();
      R.render(E.getState());
      _updateTimerDisplay('penalty');
      if (!continues || E.isMatchOver()) {
        _stopBetTimer();
        if (!E.isMatchOver()) E.finalizeRound();
        else E.checkMatchOverAfterScore();
        R.render(E.getState());
        R.showRoundResultModal(E.getState());
      }
    }, 1000);
  }

  function _stopBetTimer() {
    if (_timerInterval !== null) { clearInterval(_timerInterval); _timerInterval = null; }
    _timerPenaltyActive = false;
    const wrapper = document.getElementById('timer-wrapper');
    if (wrapper) { wrapper.style.display = 'none'; wrapper.className = 'timer-wrapper'; }
    const fill  = document.getElementById('timer-fill');
    if (fill)   { fill.style.width = '100%'; fill.className = 'timer-fill'; }
    const el    = document.getElementById('bet-timer');
    if (el) el.textContent = C.BET_TIMER_SECONDS;
    const pmsg  = document.getElementById('timer-penalty-msg');
    if (pmsg) pmsg.textContent = '';
  }

  function _updateTimerDisplay(mode) {
    const el      = document.getElementById('bet-timer');
    const fill    = document.getElementById('timer-fill');
    const wrapper = document.getElementById('timer-wrapper');
    const pmsg    = document.getElementById('timer-penalty-msg');
    if (!el) return;
    const { minRaise } = E.getState().round;

    if (mode === 'penalty') {
      el.textContent = '!';
      if (fill)    { fill.style.width = '0%'; fill.className = 'timer-fill timer-fill--penalty'; }
      if (wrapper) wrapper.className = 'timer-wrapper timer-wrapper--penalty';
      if (pmsg)    pmsg.textContent  = I.t('timerPenaltyMsg', { n: minRaise });
    } else {
      el.textContent = _timerSecondsLeft;
      if (pmsg)  pmsg.textContent = '';
      const pct = (_timerSecondsLeft / C.BET_TIMER_SECONDS) * 100;
      if (fill) {
        fill.style.width = `${pct}%`;
        fill.className   = _timerSecondsLeft <= 5 ? 'timer-fill timer-fill--warn' : 'timer-fill';
      }
      if (wrapper) {
        wrapper.className = _timerSecondsLeft <= 5
          ? 'timer-wrapper timer-wrapper--warn' : 'timer-wrapper';
      }
    }
  }

  function _startBuildTimers() {
    _stopBuildTimers();
    _buildTimerSecondsLeft   = BUILD_TIMER_SECONDS;
    _buildTimerPenaltyActive = false;

    const wrapper = document.getElementById('build-timer-wrapper');
    if (wrapper) wrapper.style.display = 'block';
    _updateBuildTimerDisplay();

    // 玩家计时器：20 秒，超时按秒扣分
    _buildTimerInterval = setInterval(() => {
      _buildTimerSecondsLeft--;
      if (_buildTimerSecondsLeft > 0) { _updateBuildTimerDisplay(); return; }
      if (!_buildTimerPenaltyActive) { _buildTimerPenaltyActive = true; _buildTimerSecondsLeft = 0; }

      const state = E.getState();
      if (state.phase !== 'card_build' || state.player.selectionDone) {
        _stopBuildTimers(); return;
      }
      const res = E.applyBuildTimerPenalty();
      R.render(E.getState());
      _updateBuildTimerDisplay('penalty');
      if (!res.continues) _stopBuildTimers();
    }, 1000);

    // AI 计时器：随机 10–20 秒后自动确认
    const aiDelay = 10000 + Math.floor(Math.random() * 10001);
    _aiBuildTimeout = setTimeout(() => {
      _aiBuildTimeout = null;
      const state = E.getState();
      if (state.phase !== 'card_build' || state.ai.selectionDone) return;
      const aiIndices = AI.decideBuild(state);
      aiIndices.forEach(i => E.toggleCardSelection('ai', i));
      E.confirmBuild('ai');
      R.render(E.getState());
      _checkBothBuildDone();
    }, aiDelay);
  }

  // 仅重启 AI 计时器（玩家已确认选牌后，只需等待 AI）
  function _restartAIBuildTimer() {
    if (_aiBuildTimeout !== null) return; // 已在运行
    const state = E.getState();
    if (state.phase !== 'card_build' || state.ai.selectionDone) return;
    const aiDelay = 10000 + Math.floor(Math.random() * 10001);
    _aiBuildTimeout = setTimeout(() => {
      _aiBuildTimeout = null;
      const st = E.getState();
      if (st.phase !== 'card_build' || st.ai.selectionDone) return;
      const aiIndices = AI.decideBuild(st);
      aiIndices.forEach(i => E.toggleCardSelection('ai', i));
      E.confirmBuild('ai');
      R.render(E.getState());
      _checkBothBuildDone();
    }, aiDelay);
  }

  function _stopBuildTimers() {
    if (_buildTimerInterval !== null) { clearInterval(_buildTimerInterval); _buildTimerInterval = null; }
    if (_aiBuildTimeout !== null) { clearTimeout(_aiBuildTimeout); _aiBuildTimeout = null; }
    _buildTimerPenaltyActive = false;
    const wrapper = document.getElementById('build-timer-wrapper');
    if (wrapper) { wrapper.style.display = 'none'; wrapper.className = 'timer-wrapper'; }
    const fill = document.getElementById('build-timer-fill');
    if (fill) { fill.style.width = '100%'; fill.className = 'timer-fill'; }
    const el = document.getElementById('build-timer');
    if (el) el.textContent = BUILD_TIMER_SECONDS;
    const pmsg = document.getElementById('build-timer-penalty-msg');
    if (pmsg) pmsg.textContent = '';
  }

  function _updateBuildTimerDisplay(mode) {
    const el      = document.getElementById('build-timer');
    const fill    = document.getElementById('build-timer-fill');
    const wrapper = document.getElementById('build-timer-wrapper');
    const pmsg    = document.getElementById('build-timer-penalty-msg');
    if (!el) return;
    const state   = E.getState();
    const penalty = Math.max(1, Math.floor(state.gameMinBet / C.INITIAL_MIN_RAISE_FACTOR));

    if (mode === 'penalty') {
      el.textContent = '!';
      if (fill)    { fill.style.width = '0%'; fill.className = 'timer-fill timer-fill--penalty'; }
      if (wrapper) wrapper.className = 'timer-wrapper timer-wrapper--penalty';
      if (pmsg)    pmsg.textContent  = I.t('timerPenaltyMsg', { n: penalty });
    } else {
      el.textContent = _buildTimerSecondsLeft;
      if (pmsg)  pmsg.textContent = '';
      const pct = (_buildTimerSecondsLeft / BUILD_TIMER_SECONDS) * 100;
      if (fill) {
        fill.style.width = `${pct}%`;
        fill.className   = _buildTimerSecondsLeft <= 5 ? 'timer-fill timer-fill--warn' : 'timer-fill';
      }
      if (wrapper) {
        wrapper.className = _buildTimerSecondsLeft <= 5
          ? 'timer-wrapper timer-wrapper--warn' : 'timer-wrapper';
      }
    }
  }

  // 检查双方是否均已完成选牌，若是则进入下注阶段
  function _checkBothBuildDone() {
    const state = E.getState();
    if (!state.player.selectionDone || !state.ai.selectionDone) return;
    _stopBuildTimers();
    E.startBetting();
    if (_checkAndHandleMatchOver()) return;
    R.render(E.getState());
    if (E.getState().round.bettorTurn === 'ai') {
      setTimeout(_aiTakeBettingAction, AI_DELAY_MS);
    } else {
      _startBetTimer();
    }
  }

  // ─── 初始化 ────────────────────────────────────────────────────────
  function init() {
    document.addEventListener('click', _onClick);
    // 点击规则弹窗内任意位置关闭
    document.addEventListener('click', e => {
      const modal = e.target.closest('.modal--rules');
      if (!modal) return;
      const action = modal.dataset.closeAction;
      if (action) {
        const handler = { close_rules: _handleCloseRules }[action];
        if (handler) handler();
      }
    });
  }

  // ─── 事件分发 ──────────────────────────────────────────────────────
  function _onClick(e) {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const index  = btn.dataset.index !== undefined ? parseInt(btn.dataset.index) : null;

    const handlers = {
      new_game:            _handleNewGame,
      toggle_card:         () => _handleToggleCard(index),
      confirm_build:       _handleConfirmBuild,
      bet:                 _handleBet,
      call:                _handleCall,
      fold:                _handleFold,
      check:               _handleCheck,
      show_cards:          _handleShowCards,
      confirm_show_normal: _handleConfirmShowNormal,
      confirm_show_allin:  _handleConfirmShowAllin,
      cancel_show:         _handleCancelShow,
      show_surrender:      _handleShowSurrender,
      confirm_surrender:   _handleConfirmSurrender,
      cancel_surrender:    _handleCancelSurrender,
      next_round:          _handleNextRound,
      close_result_modal:  _handleCloseResultModal,
      lang_toggle:         () => _handleLangToggle(btn.dataset.lang),
      exit_game:           _handleExitGame,
      cancel_exit:         () => R.hideModal(),
      show_rules:          _handleShowRules,
      close_rules:         _handleCloseRules,
      expand_log:          _handleExpandLog,
      collapse_log:        _handleCollapseLog,
      challenge_advance:   _handleChallengeAdvance,
      challenge_retry:     _handleChallengeRetry,
      challenge_restart:   _handleChallengeRestart,
    };
    if (handlers[action]) handlers[action]();
  }

  // ─── 游戏流程 ──────────────────────────────────────────────────────

  function _handleNewGame() {
    _stopBetTimer();
    _stopBuildTimers();
    R.hideModal();
    if (E.getState().phase !== C.PHASES.INIT) return;
    E.startNewGame();
    R.render(E.getState());
    _startBuildTimers();
  }

  // 切换单张牌的选中状态
  function _handleToggleCard(index) {
    if (index === null) return;
    E.toggleCardSelection('player', index);
    R.render(E.getState());
  }

  // 玩家确认选牌；若 AI 已完成则立即进入下注，否则等待 AI 计时器
  function _handleConfirmBuild() {
    const res = E.confirmBuild('player');
    if (!res.success) return;
    // 停止玩家计时器（保留 AI 计时器继续运行）
    if (_buildTimerInterval !== null) { clearInterval(_buildTimerInterval); _buildTimerInterval = null; }
    _buildTimerPenaltyActive = false;
    const w = document.getElementById('build-timer-wrapper');
    if (w) w.style.display = 'none';
    R.render(E.getState());
    _checkBothBuildDone();
  }

  // ─── 下注操作 ──────────────────────────────────────────────────────

  function _handleBet() {
    _stopBetTimer();
    const amount = parseInt(document.getElementById('bet-amount')?.value || 0);
    if (isNaN(amount) || amount <= 0) { _startBetTimer(); return; }
    const res = E.placeBet('player', amount);
    if (!res.success) { _startBetTimer(); return; }
    if (_checkAndHandleMatchOver()) return;
    R.render(E.getState());
    setTimeout(_aiTakeBettingAction, AI_DELAY_MS);
  }

  function _handleCall() {
    _stopBetTimer();
    const res = E.callBet('player');
    if (!res.success) return;
    if (_checkAndHandleMatchOver()) return;
    R.render(E.getState());
    const state = E.getState();
    if (!state.round.settled && state.round.bettorTurn === 'ai') {
      setTimeout(_aiTakeBettingAction, AI_DELAY_MS);
    } else if (!state.round.settled && state.round.bettorTurn === 'player') {
      _startBetTimer();
    }
  }

  function _handleFold() {
    _stopBetTimer();
    E.fold('player');
    if (_checkAndHandleMatchOver()) return;
    E.finalizeRound();
    R.render(E.getState());
    R.showRoundResultModal(E.getState());
  }

  function _handleCheck() {
    _stopBetTimer();
    E.stopBetting('player');
    if (_checkAndHandleMatchOver()) return;
    E.finalizeRound();
    R.render(E.getState());
    R.showRoundResultModal(E.getState());
  }

  // ─── 开牌 ──────────────────────────────────────────────────────────

  function _handleShowCards() {
    _stopBetTimer();
    R.showShowCardsConfirmModal(E.getState(), false);
  }

  function _handleConfirmShowNormal() {
    R.hideModal();
    const res = E.showCardsAndResolve('player', 'normal');
    if (!res.success) {
      if (res.reason === 'insufficient') R.showShowCardsConfirmModal(E.getState(), true);
      return;
    }
    if (_checkAndHandleMatchOver()) return;
    E.finalizeRound();
    R.render(E.getState());
    R.showRoundResultModal(E.getState());
  }

  function _handleConfirmShowAllin() {
    R.hideModal();
    const res = E.showCardsAndResolve('player', 'allin');
    if (!res.success) return;
    if (_checkAndHandleMatchOver()) return;
    E.finalizeRound();
    R.render(E.getState());
    R.showRoundResultModal(E.getState());
  }

  function _handleCancelShow() {
    R.hideModal();
    _startBetTimer();
  }

  // ─── 投降 ──────────────────────────────────────────────────────────

  function _handleShowSurrender() {
    _stopBetTimer();
    R.showSurrenderConfirmModal();
  }

  function _handleConfirmSurrender() {
    R.hideModal();
    E.fold('player');
    if (_checkAndHandleMatchOver()) return;
    E.finalizeRound();
    R.render(E.getState());
    R.showRoundResultModal(E.getState());
  }

  function _handleCancelSurrender() {
    R.hideModal();
    _startBetTimer();
  }

  // ─── AI 下注决策 ───────────────────────────────────────────────────

  function _aiTakeBettingAction() {
    const state = E.getState();
    if (state.round.settled || state.round.bettorTurn !== 'ai') return;

    const decision = AI.makeBettingDecision(state);

    switch (decision.action) {
      case 'bet':
        E.placeBet('ai', decision.amount);
        if (_checkAndHandleMatchOver()) return;
        R.render(E.getState());
        _startBetTimer();
        break;

      case 'call':
        E.callBet('ai');
        if (_checkAndHandleMatchOver()) return;
        R.render(E.getState());
        if (!E.getState().round.settled && E.getState().round.bettorTurn === 'player') {
          _startBetTimer();
        }
        break;

      case 'fold':
        E.fold('ai');
        if (_checkAndHandleMatchOver()) return;
        E.finalizeRound();
        R.render(E.getState());
        R.showRoundResultModal(E.getState());
        break;

      case 'half_reveal':
        E.halfReveal('ai');
        if (_checkAndHandleMatchOver()) return;
        E.finalizeRound();
        R.render(E.getState());
        R.showRoundResultModal(E.getState());
        break;

      case 'check':
        E.stopBetting('ai');
        if (_checkAndHandleMatchOver()) return;
        E.finalizeRound();
        R.render(E.getState());
        R.showRoundResultModal(E.getState());
        break;
    }
  }

  // ─── 比赛结束检测 ─────────────────────────────────────────────────
  function _checkAndHandleMatchOver() {
    if (!E.isMatchOver()) return false;
    if (E.checkMatchOverAfterScore()) {
      R.render(E.getState());
      R.showRoundResultModal(E.getState());
    }
    return true;
  }

  // ─── 回合 / 局切换 ─────────────────────────────────────────────────

  function _handleNextRound() {
    _stopBetTimer();
    R.hideModal();
    if (E.isGameOver() || E.isMatchOver()) {
      _showGameResult();
    } else {
      _advanceAndRender();
    }
  }

  function _handleCloseResultModal() {
    _stopBetTimer();
    R.hideModal();
    if (E.isGameOver() || E.isMatchOver()) {
      _showGameResult();
    } else {
      _advanceAndRender();
    }
  }

  // 推进到下一回合；若为最终回合则自动完成双方选牌
  function _advanceAndRender() {
    const state = E.advanceToNextRound();
    R.render(state);

    // 最终回合（手牌恰好 5 张）：双方均已预选，自动确认并进入下注，无需计时器
    if (state.player.hand.length === 5) {
      setTimeout(() => {
        E.confirmBuild('player');
        [0, 1, 2, 3, 4].forEach(i => E.toggleCardSelection('ai', i));
        E.confirmBuild('ai');
        E.startBetting();
        if (_checkAndHandleMatchOver()) return;
        R.render(E.getState());
        if (E.getState().round.bettorTurn === 'ai') {
          setTimeout(_aiTakeBettingAction, AI_DELAY_MS);
        } else {
          _startBetTimer();
        }
      }, AI_DELAY_MS);
    } else {
      // 非最终回合：启动双方组牌计时器
      _startBuildTimers();
    }
  }

  function _showGameResult() {
    const gameWinner = E.endGame();
    const state      = E.getState();
    R.render(state);

    const level      = E.getChallengeLevel();
    const C          = AirPoker.Constants;
    const playerWins = state.player.score > state.ai.score || gameWinner === 'player';

    // ── 玩家赢 → 闯关晋级 ─────────────────────────────────────────
    if (playerWins) {
      if (E.isLastChallengeLevel()) {
        const body = `
          <div class="game-result-summary challenge-clear">
            <div class="challenge-all-clear-icon">🏆</div>
            <p class="challenge-clear-desc">${I.t('challengeAllClearDesc', { score: state.player.score })}</p>
          </div>`;
        const footer = `
          <button class="btn btn--primary" data-action="challenge_restart">${I.t('challengeRestartBtn')}</button>
          <button class="btn btn--ghost" onclick="location.href='index.html'">${I.t('challengeMenuBtn')}</button>`;
        R.showModal(I.t('challengeAllClear'), body, footer);
        return;
      }

      const nextLevel = level + 1;
      const nextCfg   = C.CHALLENGE_LEVELS[nextLevel - 1];
      const body = `
        <div class="game-result-summary">
          <div class="score-display">
            <span>${I.t('scoreYou')}: <strong>${state.player.score}</strong></span>
            <span>${I.t('scoreAI')}: <strong>${state.ai.score}</strong></span>
          </div>
          <p class="challenge-desc">${I.t('challengeAdvanceDesc', {
            playerScore: state.player.score,
            aiScore: nextCfg.aiScore,
            bet: nextCfg.firstRoundBet
          })}</p>
        </div>`;
      const footer = `
        <button class="btn btn--primary" data-action="challenge_advance">${I.t('challengeAdvanceBtn', { n: nextLevel })}</button>
        <button class="btn btn--ghost" onclick="location.href='index.html'">${I.t('challengeMenuBtn')}</button>`;
      R.showModal(I.t('challengeWin'), body, footer);
      return;
    }

    // ── 玩家输 → 重试 ─────────────────────────────────────────────
    const cfg = C.CHALLENGE_LEVELS[level - 1];
    const body = `
      <div class="game-result-summary">
        <div class="game-winner-text" style="color:rgba(255,90,90,.9)">${I.t('challengeLevelFail', { n: level })}</div>
        <div class="score-display">
          <span>${I.t('scoreYou')}: <strong>${state.player.score}</strong></span>
          <span>${I.t('scoreAI')}: <strong>${state.ai.score}</strong></span>
        </div>
        <p class="challenge-desc">${I.t('challengeRetryDesc', {
          score: state.levelEntryScore,
          aiScore: cfg.aiScore
        })}</p>
      </div>`;
    const footer = `
      <button class="btn btn--primary" data-action="challenge_retry">${I.t('challengeRetryBtn')}</button>
      <button class="btn btn--ghost" onclick="location.href='index.html'">${I.t('challengeMenuBtn')}</button>`;
    R.showModal(I.t('challengeLevelFail', { n: level }), body, footer);
  }

  // ─── 游戏记录展开/收起 ────────────────────────────────────────────
  let _logOpenedDuringBet   = false;
  let _logOpenedDuringBuild = false;

  function _handleExpandLog() {
    const state = E.getState();
    _logOpenedDuringBet = state.phase === C.PHASES.BETTING
      && !state.round.settled
      && state.round.bettorTurn === 'player';
    _logOpenedDuringBuild = state.phase === 'card_build'
      && !state.player.selectionDone;
    _stopBetTimer();
    _stopBuildTimers();
    document.getElementById('game-log-panel').style.display = 'flex';
    document.getElementById('game-log-bar').style.display   = 'none';
  }

  // 暂停后恢复正确的计时器（根据当前实际状态判断，而非依赖标志）
  function _resumeAfterPause() {
    const state = E.getState();
    if (state.phase === C.PHASES.BETTING && !state.round.settled && state.round.bettorTurn === 'player') {
      _startBetTimer();
    } else if (state.phase === 'card_build' && !state.ai.selectionDone) {
      if (!state.player.selectionDone) {
        // 玩家还未确认，重启全套计时器
        _startBuildTimers();
      } else {
        // 玩家已确认，只重启 AI 计时器
        _restartAIBuildTimer();
      }
    }
  }

  function _handleCollapseLog() {
    const panel = document.getElementById('game-log-panel');
    panel.classList.add('game-log-panel--closing');
    panel.addEventListener('animationend', () => {
      panel.style.display = 'none';
      panel.classList.remove('game-log-panel--closing');
      document.getElementById('game-log-bar').style.display = '';
      _logOpenedDuringBet = false;
      _logOpenedDuringBuild = false;
      _resumeAfterPause();
    }, { once: true });
  }

  // ─── 游戏规则弹窗 ─────────────────────────────────────────────────
  let _rulesOpenedDuringBet   = false;
  let _rulesOpenedDuringBuild = false;

  function _handleShowRules() {
    const state = E.getState();
    _rulesOpenedDuringBet = state.phase === C.PHASES.BETTING
      && !state.round.settled
      && state.round.bettorTurn === 'player';
    _rulesOpenedDuringBuild = state.phase === 'card_build'
      && !state.player.selectionDone;

    _stopBetTimer();
    _stopBuildTimers();

    const lang = I.getLang();
    const body = lang === 'zh' ? _crazyRulesZH() : _crazyRulesEN();
    R.showModal(I.t('crazyRulesTitle'), body, '', 'close_rules', 'modal--rules');
  }

  function _handleCloseRules() {
    R.hideModal();
    _rulesOpenedDuringBet = false;
    _rulesOpenedDuringBuild = false;
    _resumeAfterPause();
  }

  function _crazyRulesZH() {
    return `<div class="rb-body">
      <div class="rb-section">
        <div class="rb-head"><i class="rb-head-icon">🔥</i>基本玩法</div>
        <p class="rb-p">每局各发 <strong>10</strong> 张手牌，共 <strong>5</strong> 回合。每回合从手中选 5 张组成「数字牌」参与对决，余下的牌保留到下回合使用。</p>
      </div>
      <div class="rb-section">
        <div class="rb-head"><i class="rb-head-icon">🃏</i>补牌节奏</div>
        <div class="rb-grid">
          <div class="rb-item"><span class="rb-tag">回合 1–3 后</span>各补 5 张（回到 10 张）</div>
          <div class="rb-item"><span class="rb-tag">回合 4 后</span>不再补牌</div>
          <div class="rb-item"><span class="rb-tag">回合 5</span>剩余 5 张全部自动选中</div>
          <div class="rb-item"><span class="rb-tag">牌库 ≤ 2</span>余牌翻面双方可见</div>
        </div>
      </div>
      <div class="rb-section">
        <div class="rb-head"><i class="rb-head-icon">⏱</i>选牌计时</div>
        <div class="rb-row">
          <span class="rb-who rb-who--player">你</span>
          <span>20 秒选牌；超时每秒扣 底注 ÷ 5 积分</span>
        </div>
        <div class="rb-row">
          <span class="rb-who rb-who--ai">AI</span>
          <span>随机 10–20 秒后自动完成选牌</span>
        </div>
      </div>
      <div class="rb-section">
        <div class="rb-head"><i class="rb-head-icon">🔒</i>信息保密 &amp; 下注</div>
        <p class="rb-p">对手手牌构成全程保密，仅知其数字总和。下注阶段同经典模式：追注 / 跟注 / 开牌 / 投降，限时 20 秒。</p>
      </div>
      <div class="rb-section">
        <div class="rb-head"><i class="rb-head-icon">🏆</i>闯关模式</div>
        <p class="rb-p">共 <strong>5</strong> 关，赢得本局即晋级，积分携带至下一关挑战更强 AI。</p>
      </div>
    </div>`;
  }

  function _crazyRulesEN() {
    return `<div class="rb-body">
      <div class="rb-section">
        <div class="rb-head"><i class="rb-head-icon">🔥</i>Basics</div>
        <p class="rb-p">Each game deals <strong>10</strong> cards over <strong>5</strong> rounds. Each round pick 5 to form your number card — the remaining cards carry over to next round.</p>
      </div>
      <div class="rb-section">
        <div class="rb-head"><i class="rb-head-icon">🃏</i>Dealing Schedule</div>
        <div class="rb-grid">
          <div class="rb-item"><span class="rb-tag">After R 1–3</span>receive 5 new cards (back to 10)</div>
          <div class="rb-item"><span class="rb-tag">After R 4</span>no more dealing</div>
          <div class="rb-item"><span class="rb-tag">Round 5</span>remaining 5 auto-selected</div>
          <div class="rb-item"><span class="rb-tag">Deck ≤ 2</span>remainder revealed publicly</div>
        </div>
      </div>
      <div class="rb-section">
        <div class="rb-head"><i class="rb-head-icon">⏱</i>Build Timer</div>
        <div class="rb-row">
          <span class="rb-who rb-who--player">You</span>
          <span>20s to pick; overtime deducts ante ÷ 5 per second</span>
        </div>
        <div class="rb-row">
          <span class="rb-who rb-who--ai">AI</span>
          <span>auto-selects after random 10–20s delay</span>
        </div>
      </div>
      <div class="rb-section">
        <div class="rb-head"><i class="rb-head-icon">🔒</i>Secrecy &amp; Betting</div>
        <p class="rb-p">Opponent's hand is always secret — you only see their number total. Betting is same as Classic: Raise / Call / Show / Surrender, 20s timer.</p>
      </div>
      <div class="rb-section">
        <div class="rb-head"><i class="rb-head-icon">🏆</i>Challenge Mode</div>
        <p class="rb-p"><strong>5</strong> levels — win to advance, carrying your score against a stronger AI.</p>
      </div>
    </div>`;
  }

  // ── 闯关模式操作 ──────────────────────────────────────────────────
  function _handleChallengeAdvance() {
    R.hideModal();
    _stopBuildTimers();
    E.advanceToNextLevel();
    E.startNewGame();
    R.render(E.getState());
    _startBuildTimers();
  }

  function _handleChallengeRetry() {
    R.hideModal();
    _stopBuildTimers();
    E.retryCurrentLevel();
    E.startNewGame();
    R.render(E.getState());
    _startBuildTimers();
  }

  function _handleChallengeRestart() {
    R.hideModal();
    _stopBuildTimers();
    E.init();
    R.render(E.getState());
  }

  // ─── 语言切换 ──────────────────────────────────────────────────────
  function _handleLangToggle(lang) {
    if (!lang) return;
    I.setLang(lang);
    document.querySelectorAll('.lang-btn').forEach(b => {
      b.classList.toggle('lang-btn--active', b.dataset.lang === lang);
    });
    R.render(E.getState());
  }

  // ─── 退出游戏 ──────────────────────────────────────────────────────
  function _handleExitGame() {
    _stopBetTimer();
    _stopBuildTimers();
    const body = `
      <div style="text-align:center;padding:12px 0">
        <p style="font-size:1.05rem;margin-bottom:8px;">${I.t('exitConfirm')}</p>
        <p style="color:rgba(255,255,255,.4);font-size:.82rem;">${I.t('exitNote')}</p>
      </div>`;
    const footer = `
      <button class="btn btn--danger" onclick="location.href='index.html'">${I.t('exitConfirmBtn')}</button>
      <button class="btn btn--ghost" data-action="cancel_exit">${I.t('cancelBtn')}</button>`;
    R.showModal(I.t('exitTitle'), body, footer);
  }

  return { init };
})();
