'use strict';
window.AirPoker = window.AirPoker || {};

AirPoker.EventHandlers = (() => {
  const E = AirPoker.GameEngine;
  const AI = AirPoker.AI;
  const R = AirPoker.Renderer;
  const C = AirPoker.Constants;
  const I = AirPoker.I18n;

  const AI_DELAY_MS = 900;
  const CARD_PLAY_ANIM_MS = 550; // card fly-out animation duration

  // ─── 下注计时器状态 ────────────────────────────────────────────────
  let _timerInterval = null;
  let _timerSecondsLeft = 0;
  let _timerPenaltyActive = false;

  function _startBetTimer() {
    _stopBetTimer();
    _timerSecondsLeft = C.BET_TIMER_SECONDS;
    _timerPenaltyActive = false;

    const wrapper = document.getElementById('timer-wrapper');
    if (wrapper) wrapper.style.display = 'block';
    _updateTimerDisplay();

    _timerInterval = setInterval(() => {
      _timerSecondsLeft--;
      if (_timerSecondsLeft > 0) {
        _updateTimerDisplay();
        return;
      }
      if (!_timerPenaltyActive) {
        _timerPenaltyActive = true;
        _timerSecondsLeft = 0;
      }
      const state = E.getState();
      if (state.phase !== C.PHASES.BETTING || state.round.settled
          || state.round.bettorTurn !== 'player') {
        _stopBetTimer();
        return;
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
    if (_timerInterval !== null) {
      clearInterval(_timerInterval);
      _timerInterval = null;
    }
    _timerPenaltyActive = false;

    const wrapper = document.getElementById('timer-wrapper');
    if (wrapper) { wrapper.style.display = 'none'; wrapper.className = 'timer-wrapper'; }
    const fill = document.getElementById('timer-fill');
    if (fill) { fill.style.width = '100%'; fill.className = 'timer-fill'; }
    const el = document.getElementById('bet-timer');
    if (el) el.textContent = C.BET_TIMER_SECONDS;
    const pmsg = document.getElementById('timer-penalty-msg');
    if (pmsg) pmsg.textContent = '';
  }

  function _updateTimerDisplay(mode) {
    const el = document.getElementById('bet-timer');
    const fill = document.getElementById('timer-fill');
    const wrapper = document.getElementById('timer-wrapper');
    const pmsg = document.getElementById('timer-penalty-msg');
    if (!el) return;
    const { minRaise } = E.getState().round;

    if (mode === 'penalty') {
      el.textContent = '!';
      if (fill) { fill.style.width = '0%'; fill.className = 'timer-fill timer-fill--penalty'; }
      if (wrapper) wrapper.className = 'timer-wrapper timer-wrapper--penalty';
      if (pmsg) pmsg.textContent = I.t('timerPenaltyMsg', { n: minRaise });
    } else {
      el.textContent = _timerSecondsLeft;
      if (pmsg) pmsg.textContent = '';
      const pct = (_timerSecondsLeft / C.BET_TIMER_SECONDS) * 100;
      if (fill) {
        fill.style.width = `${pct}%`;
        fill.className = _timerSecondsLeft <= 5 ? 'timer-fill timer-fill--warn' : 'timer-fill';
      }
      if (wrapper) {
        wrapper.className = _timerSecondsLeft <= 5
          ? 'timer-wrapper timer-wrapper--warn'
          : 'timer-wrapper';
      }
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

  // ─── 统一点击事件分发器 ────────────────────────────────────────────

  function _onClick(e) {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const index = btn.dataset.index !== undefined ? parseInt(btn.dataset.index) : null;

    const handlers = {
      new_game:            _handleNewGame,
      start_rounds:        _handleStartRounds,
      peek:                () => _handlePeek(index),
      select:              () => _handleSelectCard(index),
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

  // ─── 游戏流程处理器 ────────────────────────────────────────────────

  function _handleNewGame() {
    _stopBetTimer();
    R.hideModal();
    // 仅在 INIT 阶段时响应（挑战系统有专属按钮处理 GAME_RESULT）
    if (E.getState().phase !== C.PHASES.INIT) return;
    const newState = E.startNewGame();
    AI.decidePeeks(newState).forEach(i => E.peekCard('ai', i));
    R.render(E.getState());
  }

  function _handleStartRounds() {
    E.startRound();
    R.render(E.getState());
  }

  function _handlePeek(index) {
    const result = E.peekCard('player', index);
    if (result.success) R.render(E.getState());
  }

  function _handleSelectCard(index) {
    const res = E.selectCard('player', index);
    if (!res.success) return;
    R.render(E.getState());

    // Animate the chosen card flying toward center before the board re-renders
    requestAnimationFrame(() => {
      const hands = document.getElementById('player-hands');
      if (hands) {
        const slots = hands.querySelectorAll('.nc-slot');
        if (slots[index]) slots[index].classList.add('nc-slot--playing');
      }
    });

    setTimeout(_aiSelectAndConfirm, AI_DELAY_MS);
  }

  function _aiSelectAndConfirm() {
    const state = E.getState();
    const aiIndex = AI.selectCard(state);
    if (aiIndex === null) return;
    E.selectCard('ai', aiIndex);
    E.confirmCardSelections();
    if (E.checkMatchOverAfterScore()) {
      R.render(E.getState());
      R.showRoundResultModal(E.getState());
      return;
    }
    R.render(E.getState());
    if (E.getState().round.bettorTurn === 'ai') {
      setTimeout(_aiTakeBettingAction, AI_DELAY_MS);
    } else {
      _startBetTimer();
    }
  }

  // ─── 下注操作处理器 ────────────────────────────────────────────────

  function _handleBet() {
    _stopBetTimer();
    const amount = parseInt(document.getElementById('bet-amount')?.value || 0);
    if (isNaN(amount) || amount <= 0) {
      const msgEl = document.getElementById('game-message');
      if (msgEl) msgEl.textContent = I.t('bettingMsg', { pot: E.getState().round.pot, whose: I.t('bettingWhoseYou') });
      _startBetTimer();
      return;
    }
    const res = E.placeBet('player', amount);
    if (!res.success) {
      const msgEl = document.getElementById('game-message');
      if (msgEl) msgEl.textContent = res.reason || I.t('bettingMsg', { pot: E.getState().round.pot, whose: I.t('bettingWhoseYou') });
      _startBetTimer();
      return;
    }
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

  // ─── 开牌操作处理器 ────────────────────────────────────────────────

  function _handleShowCards() {
    _stopBetTimer();
    R.showShowCardsConfirmModal(E.getState(), false);
  }

  function _handleConfirmShowNormal() {
    R.hideModal();
    const res = E.showCardsAndResolve('player', 'normal');
    if (!res.success) {
      if (res.reason === 'insufficient') {
        R.showShowCardsConfirmModal(E.getState(), true);
      }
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

  // ─── 投降操作处理器 ────────────────────────────────────────────────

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

  // ─── AI 下注决策循环 ───────────────────────────────────────────────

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

  // ─── 比赛结束检测辅助函数 ──────────────────────────────────────────

  function _checkAndHandleMatchOver() {
    if (!E.isMatchOver()) return false;
    if (E.checkMatchOverAfterScore()) {
      R.render(E.getState());
      R.showRoundResultModal(E.getState());
    }
    return true;
  }

  // ─── 回合 / 游戏局切换 ─────────────────────────────────────────────

  function _handleNextRound() {
    _stopBetTimer();
    if (E.isGameOver() || E.isMatchOver()) {
      _showGameResult();
    } else {
      E.startRound();
      R.render(E.getState());
    }
  }

  function _handleCloseResultModal() {
    _stopBetTimer();
    R.hideModal();
    if (E.isGameOver() || E.isMatchOver()) {
      _showGameResult();
    } else {
      E.startRound();
      R.render(E.getState());
    }
  }

  function _showGameResult() {
    const gameWinner = E.endGame();
    const state      = E.getState();
    R.render(state);

    const level      = E.getChallengeLevel();
    const playerWins = state.player.score > state.ai.score;
    const isMatchEnd = E.isMatchOver();

    // ── 玩家赢得本局 → 检查闯关晋级 ──────────────────────────────────
    if (playerWins || (gameWinner === 'player')) {
      if (E.isLastChallengeLevel()) {
        // 全部通关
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

      // 晋级下一关
      const nextLevel   = level + 1;
      const nextCfg     = C.CHALLENGE_LEVELS[nextLevel - 1];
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

    // ── 玩家输掉本局 → 重试或返回 ──────────────────────────────────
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

  // ─── 语言切换 ──────────────────────────────────────────────────────

  function _handleLangToggle(lang) {
    if (!lang) return;
    I.setLang(lang);
    // 更新按钮激活状态
    document.querySelectorAll('.lang-btn').forEach(b => {
      b.classList.toggle('lang-btn--active', b.dataset.lang === lang);
    });
    R.render(E.getState());
  }

  // ─── 游戏规则弹窗 ─────────────────────────────────────────────────
  // ─── 游戏记录展开/收起 ────────────────────────────────────────────
  let _logOpenedDuringBet = false;

  function _handleExpandLog() {
    const state = E.getState();
    _logOpenedDuringBet = state.phase === C.PHASES.BETTING
      && !state.round.settled
      && state.round.bettorTurn === 'player';
    _stopBetTimer();
    document.getElementById('game-log-panel').style.display = 'flex';
    document.getElementById('game-log-bar').style.display   = 'none';
  }

  function _handleCollapseLog() {
    const panel = document.getElementById('game-log-panel');
    panel.classList.add('game-log-panel--closing');
    panel.addEventListener('animationend', () => {
      panel.style.display = 'none';
      panel.classList.remove('game-log-panel--closing');
      document.getElementById('game-log-bar').style.display = '';
      if (_logOpenedDuringBet) {
        _logOpenedDuringBet = false;
        _startBetTimer();
      }
    }, { once: true });
  }

  // 记录打开规则时的状态，用于关闭后恢复计时器
  let _rulesOpenedDuringBet = false;

  function _handleShowRules() {
    const state = E.getState();
    _rulesOpenedDuringBet = state.phase === C.PHASES.BETTING
      && !state.round.settled
      && state.round.bettorTurn === 'player';
    _stopBetTimer();
    const lang = I.getLang();
    const body = lang === 'zh' ? _classicRulesZH() : _classicRulesEN();
    R.showModal(I.t('classicRulesTitle'), body, '', 'close_rules', 'modal--rules');
  }

  function _handleCloseRules() {
    R.hideModal();
    if (_rulesOpenedDuringBet) {
      _rulesOpenedDuringBet = false;
      _startBetTimer();
    }
  }

  function _classicRulesZH() {
    return `<div class="rb-body">
      <div class="rb-section">
        <div class="rb-head"><i class="rb-head-icon">🃏</i>数字牌</div>
        <p class="rb-p">每人各持 <strong>5</strong> 张数字牌，每张由 5 张扑克牌组成。前 3 张 <strong>明牌</strong>（对手可见点数总和）/ 后 2 张 <strong>暗牌</strong>（隐藏）。游戏前可偷看最多 2 张暗牌构成。</p>
      </div>
      <div class="rb-section">
        <div class="rb-head"><i class="rb-head-icon">🔄</i>每回合流程</div>
        <ol class="rb-ol">
          <li><strong>选牌</strong> — 各选一张未出过的数字牌</li>
          <li><strong>底注</strong> — 双方自动各投底注入池</li>
          <li><strong>下注</strong> — 追注 / 跟注 / 开牌 / 投降（限时 20s）</li>
          <li><strong>结算</strong> — 点数大者赢底池；平局均分</li>
        </ol>
      </div>
      <div class="rb-section">
        <div class="rb-head"><i class="rb-head-icon">⏱</i>规则细节</div>
        <div class="rb-grid">
          <div class="rb-item"><span class="rb-tag">超时</span>每秒扣最低追注额入池</div>
          <div class="rb-item"><span class="rb-tag">底注递增</span>下回合 = 本底池 ÷ 2</div>
          <div class="rb-item"><span class="rb-tag">余牌公示</span>52 张后 ≤ 2 张翻面可见</div>
          <div class="rb-item"><span class="rb-tag">败者特权</span>可查看胜者牌型构成</div>
        </div>
      </div>
      <div class="rb-section">
        <div class="rb-head"><i class="rb-head-icon">🏆</i>闯关模式</div>
        <p class="rb-p">共 <strong>5</strong> 关，赢得本局即晋级，积分携带至下一关挑战更强 AI。</p>
      </div>
    </div>`;
  }

  function _classicRulesEN() {
    return `<div class="rb-body">
      <div class="rb-section">
        <div class="rb-head"><i class="rb-head-icon">🃏</i>Number Cards</div>
        <p class="rb-p">Each player holds <strong>5</strong> number cards, each built from 5 poker cards. First 3 are <strong>face-up</strong> (opponent sees total) / last 2 are <strong>face-down</strong> (hidden). Peek at up to 2 hidden cards before play.</p>
      </div>
      <div class="rb-section">
        <div class="rb-head"><i class="rb-head-icon">🔄</i>Round Flow</div>
        <ol class="rb-ol">
          <li><strong>Pick</strong> — choose one unplayed number card</li>
          <li><strong>Ante</strong> — both auto-pay the ante into the pot</li>
          <li><strong>Bet</strong> — Raise / Call / Show / Surrender (20s timer)</li>
          <li><strong>Settle</strong> — higher number wins; ties split evenly</li>
        </ol>
      </div>
      <div class="rb-section">
        <div class="rb-head"><i class="rb-head-icon">⏱</i>Rules Details</div>
        <div class="rb-grid">
          <div class="rb-item"><span class="rb-tag">Overtime</span>deducts min raise/sec into pot</div>
          <div class="rb-item"><span class="rb-tag">Rising ante</span>next = last pot ÷ 2</div>
          <div class="rb-item"><span class="rb-tag">Public cards</span>≤ 2 revealed after 52 dealt</div>
          <div class="rb-item"><span class="rb-tag">Loser</span>may view winner's hand composition</div>
        </div>
      </div>
      <div class="rb-section">
        <div class="rb-head"><i class="rb-head-icon">🏆</i>Challenge Mode</div>
        <p class="rb-p"><strong>5</strong> levels — win to advance, carrying your score against a stronger AI.</p>
      </div>
    </div>`;
  }

  // ─── 闯关模式操作 ─────────────────────────────────────────────────
  function _handleChallengeAdvance() {
    R.hideModal();
    E.advanceToNextLevel();
    const state = E.startNewGame();
    AI.decidePeeks(state).forEach(i => E.peekCard('ai', i));
    R.render(E.getState());
  }

  function _handleChallengeRetry() {
    R.hideModal();
    E.retryCurrentLevel();
    const state = E.startNewGame();
    AI.decidePeeks(state).forEach(i => E.peekCard('ai', i));
    R.render(E.getState());
  }

  function _handleChallengeRestart() {
    R.hideModal();
    E.init();
    R.render(E.getState());
  }

  // ─── 退出游戏 ──────────────────────────────────────────────────────

  function _handleExitGame() {
    _stopBetTimer();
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
